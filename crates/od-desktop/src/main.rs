//! Tauri bridge: exposes the Rust `Store` to the web UI in `ui/`.
//!
//! Every write goes through the same steps as the egui schedule board:
//! feature and permission gate, history snapshot, `Store` write, then audit.
//! The web client never talks to MySQL directly.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::collections::HashMap;
use std::sync::Arc;

use chrono::{Duration, Local, NaiveDate, NaiveDateTime};
use od_core::{is_waitlist, pattern_for_length};
use od_db::{Backend, DemoStore, MySqlStore, SchemaMode, Store};
use od_domain::{
    Appointment, AppointmentChange, AppointmentChangeAction, AppointmentStatus, FeatureKey,
    FeatureSettings, Id, Permission, SecurityEvent, Session,
};
use serde::{Deserialize, Serialize};
use tauri::State;

const DATE_TIME: &str = "%Y-%m-%dT%H:%M:%S";

struct AppState {
    store: Arc<dyn Store>,
    features: FeatureSettings,
    db_label: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AppInfo {
    db_label: String,
    user_name: String,
    can_edit_appointments: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct OperatoryDto {
    id: String,
    name: String,
    abbr: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AppointmentDto {
    apt_num: Id,
    pat_num: Id,
    patient: String,
    start: String,
    length_min: u32,
    operatory_id: String,
    status: String,
    is_asap: bool,
    notes: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct PatientDto {
    pat_num: Id,
    name: String,
    phone: String,
    birth_date: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ProviderDto {
    id: String,
    name: String,
    abbr: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MoveRequest {
    apt_num: Id,
    start: String,
    length_min: u32,
    operatory_id: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ScheduleWaitlistRequest {
    apt_num: Id,
    date: String,
    start_min: u32,
    operatory_id: String,
    provider_id: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CreateRequest {
    pat_num: Id,
    start: String,
    length_min: u32,
    operatory_id: String,
    provider_id: String,
    notes: String,
}

fn open_store(features: &FeatureSettings) -> Result<(Arc<dyn Store>, String), String> {
    if features.enabled(FeatureKey::PreferDemoData) {
        return Ok((
            Arc::new(Backend::Demo(DemoStore::seeded())),
            "Demo data (forced in Settings)".into(),
        ));
    }
    match std::env::var("ODCLINIC_DB_URL") {
        Ok(url) => {
            let mode = if std::env::var("ODCLINIC_ALLOW_SCHEMA_BOOTSTRAP").as_deref() == Ok("1") {
                SchemaMode::BootstrapPortLocal
            } else {
                SchemaMode::Strict
            };
            let store = MySqlStore::with_mode(&url, mode)
                .map_err(|err| format!("MySQL startup failed: {err}"))?;
            Ok((
                Arc::new(Backend::MySql(store)),
                format!("MySQL (ODCLINIC_DB_URL, {mode:?})"),
            ))
        }
        Err(_) => Ok((
            Arc::new(Backend::Demo(DemoStore::seeded())),
            "Demo data (set ODCLINIC_DB_URL for MySQL)".into(),
        )),
    }
}

fn enforce(state: &AppState) -> bool {
    state.features.enabled(FeatureKey::EnforcePermissions)
}

fn session() -> Session {
    Session::local()
}

fn can_edit_appointments(state: &AppState) -> bool {
    state.features.enabled(FeatureKey::AppointmentEdit)
        && od_core::auth::can(Permission::APPOINTMENT_EDIT, &session(), enforce(state))
}

fn status_name(status: AppointmentStatus) -> &'static str {
    match status {
        AppointmentStatus::Unscheduled => "Unscheduled",
        AppointmentStatus::Scheduled => "Scheduled",
        AppointmentStatus::Complete => "Complete",
        AppointmentStatus::UnschedList => "Pin board",
        AppointmentStatus::Asap => "ASAP",
        AppointmentStatus::Broken => "Broken",
        AppointmentStatus::Planned => "Planned",
        AppointmentStatus::PtNote => "Note",
        AppointmentStatus::PtNoteCompleted => "Note (done)",
    }
}

fn parse_start(value: &str) -> Result<NaiveDateTime, String> {
    NaiveDateTime::parse_from_str(value, DATE_TIME)
        .map_err(|_| format!("Start time must look like 2026-12-03T09:20:00, got '{value}'"))
}

fn to_dto(apt: &Appointment, patients: &HashMap<Id, String>) -> AppointmentDto {
    AppointmentDto {
        apt_num: apt.apt_num,
        pat_num: apt.pat_num,
        patient: patients
            .get(&apt.pat_num)
            .cloned()
            .unwrap_or_else(|| format!("Patient #{}", apt.pat_num)),
        start: apt.apt_datetime.format(DATE_TIME).to_string(),
        length_min: apt.apt_length,
        operatory_id: apt.operatory_num.to_string(),
        status: status_name(apt.apt_status).into(),
        is_asap: apt.priority == od_domain::RecallPriority::Asap,
        notes: apt.notes.clone(),
    }
}

fn patient_names(state: &AppState) -> Result<HashMap<Id, String>, String> {
    Ok(state
        .store
        .list_patients()?
        .into_iter()
        .map(|p| (p.pat_num, p.display_name()))
        .collect())
}

#[tauri::command]
fn app_info(state: State<'_, AppState>) -> AppInfo {
    AppInfo {
        db_label: state.db_label.clone(),
        user_name: session().user_name,
        can_edit_appointments: can_edit_appointments(&state),
    }
}

#[tauri::command]
fn list_operatories(state: State<'_, AppState>) -> Result<Vec<OperatoryDto>, String> {
    Ok(state
        .store
        .list_operatories()?
        .into_iter()
        .filter(|op| !op.is_hidden)
        .map(|op| OperatoryDto {
            id: op.operatory_num.to_string(),
            name: op.description,
            abbr: op.abbrev,
        })
        .collect())
}

#[tauri::command]
fn list_appointments(date: String, state: State<'_, AppState>) -> Result<Vec<AppointmentDto>, String> {
    let day = NaiveDate::parse_from_str(&date, "%Y-%m-%d")
        .map_err(|_| format!("Date must look like 2026-12-03, got '{date}'"))?;
    let from = day.and_hms_opt(0, 0, 0).ok_or("invalid start of day")?;
    let to = from + Duration::days(1);
    let names = patient_names(&state)?;
    Ok(state
        .store
        .list_appointments(from, to)?
        .iter()
        .filter(|apt| !is_waitlist(apt))
        .map(|apt| to_dto(apt, &names))
        .collect())
}

#[tauri::command]
fn search_patients(query: String, state: State<'_, AppState>) -> Result<Vec<PatientDto>, String> {
    Ok(state
        .store
        .find_patients(query.trim())?
        .into_iter()
        .take(50)
        .map(|p| PatientDto {
            pat_num: p.pat_num,
            name: p.display_name(),
            phone: p.home_phone.clone(),
            birth_date: p.birth_date.map(|d| d.format("%Y-%m-%d").to_string()).unwrap_or_default(),
        })
        .collect())
}

#[tauri::command]
fn list_waitlist(state: State<'_, AppState>) -> Result<Vec<AppointmentDto>, String> {
    let names = patient_names(&state)?;
    Ok(state
        .store
        .list_waitlist_appointments()?
        .iter()
        .map(|apt| to_dto(apt, &names))
        .collect())
}

#[tauri::command]
fn schedule_waitlist(
    request: ScheduleWaitlistRequest,
    state: State<'_, AppState>,
) -> Result<AppointmentDto, String> {
    if !(state.features.enabled(FeatureKey::AppointmentCreate)
        && od_core::auth::can(Permission::APPOINTMENT_EDIT, &session(), enforce(&state)))
    {
        return Err("Scheduling from the pin board is turned off or not permitted.".into());
    }
    let day = NaiveDate::parse_from_str(&request.date, "%Y-%m-%d")
        .map_err(|_| format!("Date must look like 2026-12-03, got '{}'", request.date))?;
    let start = day
        .and_hms_opt((request.start_min / 60) as u32, (request.start_min % 60) as u32, 0)
        .ok_or("Invalid start time")?;
    let operatory_num: Id = request
        .operatory_id
        .parse()
        .map_err(|_| format!("Unknown operatory '{}'", request.operatory_id))?;
    let provider_num: Id = request
        .provider_id
        .parse()
        .map_err(|_| format!("Unknown provider '{}'", request.provider_id))?;

    let before = state
        .store
        .get_appointment(request.apt_num)?
        .ok_or_else(|| format!("Appointment {} no longer exists", request.apt_num))?;
    if !is_waitlist(&before) {
        return Err("That appointment is already scheduled.".into());
    }

    let mut updated = before.clone();
    updated.apt_status = AppointmentStatus::Scheduled;
    updated.apt_datetime = start;
    updated.operatory_num = operatory_num;
    updated.provider_num = provider_num;
    updated.pattern = pattern_for_length(updated.apt_length);

    if state.features.enabled(FeatureKey::AppointmentHistory) {
        let mut change = AppointmentChange::from_snapshot(&before, AppointmentChangeAction::Changed);
        change.user_num = session().user_num;
        state.store.append_appointment_change(&change)?;
    }
    state.store.upsert_appointment(&updated)?;

    if state.features.enabled(FeatureKey::AuditAppointmentChanges) {
        let event = SecurityEvent {
            security_log_num: 0,
            perm_type: Permission::APPOINTMENT_EDIT,
            user_num: session().user_num,
            log_datetime: Local::now().naive_local(),
            log_text: format!(
                "Appointment {} scheduled from the pin board at {}",
                updated.apt_num,
                updated.apt_datetime.format(DATE_TIME)
            ),
            pat_num: updated.pat_num,
        };
        state.store.append_security_log(&event)?;
    }

    let names = patient_names(&state)?;
    Ok(to_dto(&updated, &names))
}

#[tauri::command]
fn remove_waitlist(apt_num: Id, state: State<'_, AppState>) -> Result<(), String> {
    if !(state.features.enabled(FeatureKey::AppointmentDelete)
        && od_core::auth::can(Permission::APPOINTMENT_DELETE, &session(), enforce(&state)))
    {
        return Err("Removing pin-board cards is turned off or not permitted.".into());
    }
    let apt = state
        .store
        .get_appointment(apt_num)?
        .ok_or_else(|| format!("Appointment {apt_num} no longer exists"))?;
    if !is_waitlist(&apt) {
        return Err("That appointment is already scheduled.".into());
    }
    if state.features.enabled(FeatureKey::AppointmentHistory) {
        let mut change = AppointmentChange::from_snapshot(&apt, AppointmentChangeAction::Deleted);
        change.user_num = session().user_num;
        state.store.append_appointment_change(&change)?;
    }
    state.store.delete_appointment(apt_num)?;
    if state.features.enabled(FeatureKey::AuditAppointmentChanges) {
        let event = SecurityEvent {
            security_log_num: 0,
            perm_type: Permission::APPOINTMENT_DELETE,
            user_num: session().user_num,
            log_datetime: Local::now().naive_local(),
            log_text: format!("Appointment {apt_num} removed from the pin board"),
            pat_num: apt.pat_num,
        };
        state.store.append_security_log(&event)?;
    }
    Ok(())
}

/// Move and/or resize an appointment. The web grid sends the full target
/// state, so one command covers drag-move, drag-resize and operatory change.
#[tauri::command]
fn move_appointment(request: MoveRequest, state: State<'_, AppState>) -> Result<AppointmentDto, String> {
    if !can_edit_appointments(&state) {
        return Err("Appointment editing is turned off or not permitted for this user.".into());
    }
    if request.length_min == 0 || request.length_min > 24 * 60 {
        return Err("Appointment length must be between 1 and 1440 minutes.".into());
    }
    let start = parse_start(&request.start)?;
    let operatory_num: Id = request
        .operatory_id
        .parse()
        .map_err(|_| format!("Unknown operatory '{}'", request.operatory_id))?;

    let before = state
        .store
        .get_appointment(request.apt_num)?
        .ok_or_else(|| format!("Appointment {} no longer exists", request.apt_num))?;
    if is_waitlist(&before) {
        return Err("Pin board appointments are scheduled from the pin board, not the grid.".into());
    }

    let mut updated = before.clone();
    updated.apt_datetime = start;
    updated.apt_length = request.length_min;
    updated.operatory_num = operatory_num;
    updated.pattern = pattern_for_length(request.length_min);

    if state.features.enabled(FeatureKey::AppointmentHistory) {
        let mut change = AppointmentChange::from_snapshot(&before, AppointmentChangeAction::Changed);
        change.user_num = session().user_num;
        state.store.append_appointment_change(&change)?;
    }

    state.store.upsert_appointment(&updated)?;

    if state.features.enabled(FeatureKey::AuditAppointmentChanges) {
        let event = SecurityEvent {
            security_log_num: 0,
            perm_type: Permission::APPOINTMENT_EDIT,
            user_num: session().user_num,
            log_datetime: Local::now().naive_local(),
            log_text: format!(
                "Appointment {} moved on the grid to {} for {} min in operatory {}",
                updated.apt_num,
                updated.apt_datetime.format(DATE_TIME),
                updated.apt_length,
                updated.operatory_num
            ),
            pat_num: updated.pat_num,
        };
        state.store.append_security_log(&event)?;
    }

    let names = patient_names(&state)?;
    Ok(to_dto(&updated, &names))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn start_times_use_the_grid_format() {
        let parsed = parse_start("2026-12-03T09:20:00").unwrap();
        assert_eq!(parsed.format(DATE_TIME).to_string(), "2026-12-03T09:20:00");
        assert!(parse_start("2026-12-03 09:20").is_err());
        assert!(parse_start("tomorrow").is_err());
    }

    #[test]
    fn every_status_has_a_name_the_grid_can_colour() {
        for status in [
            AppointmentStatus::Scheduled,
            AppointmentStatus::Complete,
            AppointmentStatus::Broken,
            AppointmentStatus::Planned,
            AppointmentStatus::Asap,
        ] {
            assert!(!status_name(status).is_empty());
        }
        assert_eq!(status_name(AppointmentStatus::Asap), "ASAP");
    }
}

#[tauri::command]
fn list_providers(state: State<'_, AppState>) -> Result<Vec<ProviderDto>, String> {
    Ok(state
        .store
        .list_providers()?
        .into_iter()
        .filter(|p| !p.is_hidden)
        .map(|p| ProviderDto {
            id: p.provider_num.to_string(),
            name: p.display_name(),
            abbr: p.abbreviation,
        })
        .collect())
}

/// Create a scheduled visit. Refuses bookings that overlap another visit in
/// the same operatory or with the same provider, so the grid never shows a
/// double booking that the user did not explicitly accept.
#[tauri::command]
fn create_appointment(request: CreateRequest, state: State<'_, AppState>) -> Result<AppointmentDto, String> {
    if !(state.features.enabled(FeatureKey::AppointmentCreate)
        && od_core::auth::can(Permission::APPOINTMENT_CREATE, &session(), enforce(&state)))
    {
        return Err("Creating appointments is turned off or not permitted for this user.".into());
    }
    if request.pat_num == 0 {
        return Err("Choose a patient before scheduling.".into());
    }
    let patient = state
        .store
        .get_patient(request.pat_num)?
        .ok_or_else(|| format!("Patient #{} does not exist", request.pat_num))?;
    if patient.pat_status == 4 {
        return Err(format!("{} is deleted and cannot be scheduled.", patient.display_name()));
    }
    if request.length_min == 0 || request.length_min > 24 * 60 {
        return Err("Appointment length must be between 1 and 1440 minutes.".into());
    }
    let start = parse_start(&request.start)?;
    let operatory_num: Id = request
        .operatory_id
        .parse()
        .map_err(|_| format!("Unknown operatory '{}'", request.operatory_id))?;
    let provider_num: Id = request
        .provider_id
        .parse()
        .map_err(|_| format!("Unknown provider '{}'", request.provider_id))?;

    let candidate = Appointment {
        apt_num: 0,
        pat_num: request.pat_num,
        apt_datetime: start,
        apt_length: request.length_min,
        apt_status: AppointmentStatus::Scheduled,
        operatory_num,
        provider_num,
        clinic_num: 1,
        notes: request.notes.trim().to_string(),
        pattern: pattern_for_length(request.length_min),
        ..Default::default()
    };

    let day = start.date();
    let from = day.and_hms_opt(0, 0, 0).ok_or("invalid start of day")?;
    let day_visits = state.store.list_appointments(from, from + Duration::days(1))?;
    let clashes = od_core::schedule_conflicts(&candidate, &day_visits);
    if !clashes.is_empty() {
        let names = patient_names(&state)?;
        let who: Vec<String> = day_visits
            .iter()
            .filter(|apt| clashes.contains(&apt.apt_num))
            .map(|apt| {
                let name = names
                    .get(&apt.pat_num)
                    .cloned()
                    .unwrap_or_else(|| format!("#{}", apt.pat_num));
                format!("{name} at {}", apt.apt_datetime.format("%H:%M"))
            })
            .collect();
        return Err(format!(
            "That time overlaps {}. Choose another time or operatory.",
            who.join(", ")
        ));
    }

    let new_num = state.store.upsert_appointment(&candidate)?;
    if state.features.enabled(FeatureKey::AuditAppointmentChanges) {
        let event = SecurityEvent {
            security_log_num: 0,
            perm_type: Permission::APPOINTMENT_CREATE,
            user_num: session().user_num,
            log_datetime: Local::now().naive_local(),
            log_text: format!(
                "Appointment {new_num} scheduled for {} at {} for {} min in operatory {}",
                patient.display_name(),
                start.format(DATE_TIME),
                request.length_min,
                operatory_num
            ),
            pat_num: request.pat_num,
        };
        state.store.append_security_log(&event)?;
    }

    let saved = state
        .store
        .get_appointment(new_num)?
        .ok_or("The new appointment could not be read back")?;
    let names = patient_names(&state)?;
    Ok(to_dto(&saved, &names))
}

fn main() {
    let features = FeatureSettings::load();
    let (store, db_label) = match open_store(&features) {
        Ok(opened) => opened,
        Err(err) => {
            eprintln!("odclinic: {err}");
            std::process::exit(1);
        }
    };
    tauri::Builder::default()
        .manage(AppState {
            store,
            features,
            db_label,
        })
        .invoke_handler(tauri::generate_handler![
            app_info,
            list_operatories,
            list_appointments,
            search_patients,
            move_appointment,
            list_providers,
            create_appointment,
            list_waitlist,
            schedule_waitlist,
            remove_waitlist
        ])
        .run(tauri::generate_context!())
        .expect("error while running the odclinic desktop bridge");
}
