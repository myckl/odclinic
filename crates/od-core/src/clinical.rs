//! Pure rules for the clinical workflow slice: the waitlist (OD's unscheduled
//! list), correction history and appointment-time editing.
//!
//! Nothing here touches the database. The GUI uses these rules so the same
//! behaviour applies to demo data and to a real Open Dental schema.

use chrono::NaiveDateTime;
use od_domain::definitions::{Definition, DefinitionCategory};
use od_domain::*;

/// OD `ApptStatus.UnschedList = 3`. An appointment in this state is on the
/// unscheduled list; it is the port's waitlist. It is not a confirmed booking,
/// which is why removing it must never send a cancellation or reconfirmation.
pub fn is_waitlist(apt: &Appointment) -> bool {
    apt.apt_status == AppointmentStatus::UnschedList
}

/// Waitlist entries ordered the way OD's `FormUnsched` shows them: by the
/// appointment date first, then patient number for a stable order.
pub fn waitlist_appointments(appointments: &[Appointment]) -> Vec<&Appointment> {
    let mut rows: Vec<&Appointment> = appointments.iter().filter(|a| is_waitlist(a)).collect();
    rows.sort_by(|a, b| {
        a.apt_datetime
            .cmp(&b.apt_datetime)
            .then(a.pat_num.cmp(&b.pat_num))
            .then(a.apt_num.cmp(&b.apt_num))
    });
    rows
}

/// The waitlist status is a definition in OD category 13
/// (`DefCat.RecallUnschedStatus`), not a free-text field.
pub fn waitlist_status_name(definitions: &[Definition], def_num: Id) -> String {
    if def_num == 0 {
        return "—".to_string();
    }
    definitions
        .iter()
        .find(|d| {
            d.def_num == def_num && d.category == DefinitionCategory::RECALL_UNSCHED_STATUS
        })
        .map(|d| d.item_name.clone())
        .unwrap_or_else(|| format!("Definition {def_num}"))
}

/// OD's unscheduled-list statuses, alphabetised as `FormDefinitions` shows them.
pub fn waitlist_status_definitions(definitions: &[Definition]) -> Vec<&Definition> {
    let mut rows: Vec<&Definition> = definitions
        .iter()
        .filter(|d| d.category == DefinitionCategory::RECALL_UNSCHED_STATUS && !d.is_hidden)
        .collect();
    rows.sort_by(|a, b| a.item_name.to_lowercase().cmp(&b.item_name.to_lowercase()));
    rows
}

/// Turn a waitlist entry into a real booking.
///
/// OD copies the unscheduled appointment rather than editing it in place, so
/// this clears `UnschedStatus`, sets the chosen time and rebuilds `Pattern`.
/// ASAP priority is preserved: an ASAP patient promoted off the waitlist stays
/// at the top of the ASAP list.
pub fn schedule_from_waitlist(apt: &Appointment, when: NaiveDateTime, length: u32) -> Appointment {
    let mut scheduled = apt.clone();
    scheduled.apt_status = AppointmentStatus::Scheduled;
    scheduled.apt_datetime = when;
    scheduled.apt_length = length;
    scheduled.pattern = pattern_for_length(length);
    scheduled.waitlist_status = 0;
    scheduled
}

/// Parse the editable appointment date/time strictly.
///
/// The old editor used `unwrap_or_default()`, so a typo silently moved an
/// appointment to year 1970. Returning an error keeps the original value.
pub fn parse_appointment_datetime(text: &str) -> Result<NaiveDateTime, String> {
    let text = text.trim();
    if text.is_empty() {
        return Err("Enter a date and time, for example 2026-11-21 09:30.".into());
    }
    NaiveDateTime::parse_from_str(text, "%Y-%m-%d %H:%M")
        .or_else(|_| NaiveDateTime::parse_from_str(text, "%Y-%m-%d %H:%M:%S"))
        .map_err(|_| format!("Invalid date/time '{text}'. Use YYYY-MM-DD HH:MM."))
}

/// Parse the editable appointment length. OD stores one pattern character per
/// five-minute increment and allows up to nine hours in the appointment editor.
pub fn parse_appointment_length(text: &str) -> Result<u32, String> {
    let text = text.trim();
    let minutes: u32 = text
        .parse()
        .map_err(|_| format!("Invalid appointment length '{text}'. Use whole minutes."))?;
    if !(5..=540).contains(&minutes) {
        return Err("Appointment length must be between 5 and 540 minutes.".into());
    }
    if minutes % 5 != 0 {
        return Err("Appointment length must be a multiple of five minutes (OD's pattern increment).".into());
    }
    Ok(minutes)
}

/// OD `appointment.Pattern`: one character per five-minute increment.
pub fn pattern_for_length(length: u32) -> String {
    "X".repeat((length / 5).max(1) as usize)
}

/// A short before/after description for `securitylog`.
pub fn appointment_change_note(before: &Appointment, after: &Appointment) -> String {
    let mut changes: Vec<String> = Vec::new();
    if before.apt_datetime != after.apt_datetime {
        changes.push(format!(
            "time {} -> {}",
            before.apt_datetime.format("%Y-%m-%d %H:%M"),
            after.apt_datetime.format("%Y-%m-%d %H:%M")
        ));
    }
    if before.apt_length != after.apt_length {
        changes.push(format!("length {} -> {} min", before.apt_length, after.apt_length));
    }
    if before.apt_status != after.apt_status {
        changes.push(format!(
            "status {} -> {}",
            before.apt_status.label(),
            after.apt_status.label()
        ));
    }
    if before.pat_num != after.pat_num {
        changes.push(format!("patient {} -> {}", before.pat_num, after.pat_num));
    }
    if before.waitlist_status != after.waitlist_status {
        changes.push(format!(
            "waitlist status {} -> {}",
            before.waitlist_status, after.waitlist_status
        ));
    }
    if before.notes != after.notes {
        changes.push("notes changed".to_string());
    }
    if changes.is_empty() {
        format!("Appointment {} saved", after.apt_num)
    } else {
        format!("Appointment {} {}", after.apt_num, changes.join("; "))
    }
}

/// A short before/after description for a patient correction.
pub fn patient_change_note(before: &Patient, after: &Patient) -> String {
    let mut changes: Vec<String> = Vec::new();
    let pairs = [
        ("name", format!("{}, {}", before.l_name, before.f_name), format!("{}, {}", after.l_name, after.f_name)),
        ("DOB", format!("{:?}", before.birth_date), format!("{:?}", after.birth_date)),
        ("phone", before.home_phone.clone(), after.home_phone.clone()),
        ("mobile", before.wireless_phone.clone(), after.wireless_phone.clone()),
        ("work phone", before.wk_phone.clone(), after.wk_phone.clone()),
        ("email", before.email.clone(), after.email.clone()),
        ("address", before.address.clone(), after.address.clone()),
        ("address 2", before.address2.clone(), after.address2.clone()),
        ("city", before.city.clone(), after.city.clone()),
        ("state", before.state.clone(), after.state.clone()),
        ("zip", before.zip.clone(), after.zip.clone()),
        ("county", before.county.clone(), after.county.clone()),
        ("gender", before.gender.label().to_string(), after.gender.label().to_string()),
        ("title", before.title.clone(), after.title.clone()),
        ("status", before.pat_status.to_string(), after.pat_status.to_string()),
        ("billing type", before.billing_type.to_string(), after.billing_type.to_string()),
        ("chart number", before.chart_number.clone(), after.chart_number.clone()),
        ("Medicaid ID", before.medicaid_id.clone(), after.medicaid_id.clone()),
        ("guarantor", before.guarantor.to_string(), after.guarantor.to_string()),
        ("clinic", before.clinic_num.to_string(), after.clinic_num.to_string()),
        ("site", before.site_num.to_string(), after.site_num.to_string()),
        ("grade level", before.grade_level.to_string(), after.grade_level.to_string()),
        ("treatment urgency", before.urgency.to_string(), after.urgency.to_string()),
        ("primary provider", before.primary_provider_num.to_string(), after.primary_provider_num.to_string()),
        ("medical urgency note", before.med_urg_note.clone(), after.med_urg_note.clone()),
        ("premedication", before.premed.to_string(), after.premed.to_string()),
        ("preferred name", before.preferred.clone(), after.preferred.clone()),
        ("salutation", before.salutation.clone(), after.salutation.clone()),
        ("language", before.language.clone(), after.language.clone()),
        ("country", before.country.clone(), after.country.clone()),
        ("confirm method", before.prefer_confirm_method.label().to_string(), after.prefer_confirm_method.label().to_string()),
        ("contact method", before.prefer_contact_method.label().to_string(), after.prefer_contact_method.label().to_string()),
        ("recall method", before.prefer_recall_method.label().to_string(), after.prefer_recall_method.label().to_string()),
        ("confidential contact", before.prefer_contact_confidential.label().to_string(), after.prefer_contact_confidential.label().to_string()),
        ("employer", before.employer_num.to_string(), after.employer_num.to_string()),
        ("employment note", before.employment_note.clone(), after.employment_note.clone()),
        ("student status", before.student_status.clone(), after.student_status.clone()),
        ("school", before.school_name.clone(), after.school_name.clone()),
        ("ward", before.ward.clone(), after.ward.clone()),
        ("admit date", format!("{:?}", before.admit_date), format!("{:?}", after.admit_date)),
        ("first visit", format!("{:?}", before.date_first_visit), format!("{:?}", after.date_first_visit)),
        ("deceased", format!("{:?}", before.date_time_deceased), format!("{:?}", after.date_time_deceased)),
        ("appointment modification note", before.appt_mod_note.clone(), after.appt_mod_note.clone()),
        ("smoking SNOMED", before.smoking_snomed.clone(), after.smoking_snomed.clone()),
    ];
    for (label, old, new) in pairs {
        if old != new {
            changes.push(format!("{label}: '{old}' -> '{new}'"));
        }
    }
    if before.ssn != after.ssn {
        // Never put a raw SSN into the security log.
        changes.push("SSN changed".to_string());
    }
    if changes.is_empty() {
        format!("Patient {} saved", after.pat_num)
    } else {
        format!("Patient {} {}", after.pat_num, changes.join("; "))
    }
}

/// A short, content-free description of which persisted `patientnote` fields
/// changed. Note text can contain PHI, so only the field names reach the log.
pub fn patient_note_change_note(before: &PatientNote, after: &PatientNote) -> String {
    let mut changed: Vec<&str> = Vec::new();
    if before.medical != after.medical {
        changed.push("medical summary");
    }
    if before.medical_company != after.medical_company {
        changed.push("medical history");
    }
    if before.service != after.service {
        changed.push("service notes");
    }
    if before.treatment != after.treatment {
        changed.push("odontogram notes");
    }
    if before.ice_name != after.ice_name || before.ice_phone != after.ice_phone {
        changed.push("emergency contact");
    }
    if before.shares_medication_history() != after.shares_medication_history() {
        changed.push("eRx consent");
    }
    if before.pronoun != after.pronoun {
        changed.push("preferred pronoun");
    }
    if changed.is_empty() {
        format!("Clinical notes for patient {} saved", after.pat_num)
    } else {
        format!(
            "Clinical notes for patient {} edited: {}",
            after.pat_num,
            changed.join(", ")
        )
    }
}

/// Recreate the appointment a history row describes. This is the inverse of
/// `HistAppointment.ToAppt()` in Open Dental.
pub fn restore_appointment(change: &AppointmentChange) -> Appointment {
    let mut restored = change.snapshot.clone();
    restored.apt_num = if change.apt_num == 0 {
        restored.apt_num
    } else {
        change.apt_num
    };
    restored.pat_num = if change.pat_num == 0 {
        restored.pat_num
    } else {
        change.pat_num
    };
    restored
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::{NaiveDate, NaiveTime};

    fn apt(when: &str, status: AppointmentStatus) -> Appointment {
        Appointment {
            apt_num: 1,
            pat_num: 7,
            apt_datetime: NaiveDateTime::parse_from_str(when, "%Y-%m-%d %H:%M").unwrap(),
            apt_length: 30,
            apt_status: status,
            pattern: "XXXXXX".into(),
            waitlist_status: 42,
            ..Default::default()
        }
    }

    #[test]
    fn waitlist_filters_on_unsched_list_and_sorts_by_time() {
        let later = apt("2026-11-22 09:00", AppointmentStatus::UnschedList);
        let scheduled = apt("2026-11-20 09:00", AppointmentStatus::Scheduled);
        let earlier = apt("2026-11-21 08:30", AppointmentStatus::UnschedList);
        let all = [later, scheduled, earlier];
        let rows = waitlist_appointments(&all);
        assert_eq!(rows.len(), 2);
        assert_eq!(rows[0].apt_datetime, all[2].apt_datetime);
        assert_eq!(rows[1].apt_datetime, all[0].apt_datetime);
    }

    #[test]
    fn scheduling_from_waitlist_clears_status_and_rebuilds_pattern() {
        let waiting = apt("2026-11-21 08:30", AppointmentStatus::UnschedList);
        let when = NaiveDateTime::parse_from_str("2026-11-28 14:00", "%Y-%m-%d %H:%M").unwrap();
        let scheduled = schedule_from_waitlist(&waiting, when, 45);
        assert_eq!(scheduled.apt_status, AppointmentStatus::Scheduled);
        assert_eq!(scheduled.apt_datetime, when);
        assert_eq!(scheduled.apt_length, 45);
        assert_eq!(scheduled.pattern, "XXXXXXXXX");
        assert_eq!(scheduled.waitlist_status, 0);
    }

    #[test]
    fn appointment_time_parsing_rejects_typos_instead_of_defaulting() {
        assert!(parse_appointment_datetime("not a date").is_err());
        assert!(parse_appointment_datetime("").is_err());
        assert!(parse_appointment_datetime("2026-13-45 99:99").is_err());
        let parsed = parse_appointment_datetime("2026-11-21 09:30").unwrap();
        assert_eq!(parsed.date(), NaiveDate::from_ymd_opt(2026, 11, 21).unwrap());
        assert_eq!(parsed.time(), NaiveTime::from_hms_opt(9, 30, 0).unwrap());
    }

    #[test]
    fn appointment_length_uses_od_five_minute_increments() {
        assert_eq!(parse_appointment_length("45"), Ok(45));
        assert!(parse_appointment_length("43").is_err());
        assert!(parse_appointment_length("0").is_err());
        assert!(parse_appointment_length("541").is_err());
        assert!(parse_appointment_length("abc").is_err());
    }

    #[test]
    fn change_note_describes_what_was_corrected() {
        let before = apt("2026-11-21 08:30", AppointmentStatus::UnschedList);
        let after = schedule_from_waitlist(
            &before,
            NaiveDateTime::parse_from_str("2026-11-28 14:00", "%Y-%m-%d %H:%M").unwrap(),
            30,
        );
        let note = appointment_change_note(&before, &after);
        assert!(note.contains("time 2026-11-21 08:30 -> 2026-11-28 14:00"), "{note}");
        assert!(note.contains("status Unscheduled list -> Scheduled"), "{note}");
        assert!(note.contains("waitlist status 42 -> 0"), "{note}");
    }

    #[test]
    fn patient_change_note_covers_parity_fields_without_raw_ssn() {
        let before = Patient {
            pat_num: 9,
            ssn: "111-22-3333".into(),
            ..Default::default()
        };
        let after = Patient {
            pat_num: 9,
            address2: "Suite 4".into(),
            wk_phone: "555-0102".into(),
            billing_type: 3,
            chart_number: "CH-9".into(),
            ssn: "999-88-7777".into(),
            medicaid_id: "MED-9".into(),
            pat_status: 2,
            county: "Demo".into(),
            site_num: 7,
            grade_level: 6,
            urgency: 3,
            primary_provider_num: 5,
            med_urg_note: "Anticoagulant".into(),
            premed: true,
            ..Default::default()
        };
        let note = patient_change_note(&before, &after);
        for expected in [
            "address 2",
            "work phone",
            "billing type",
            "chart number",
            "Medicaid ID",
            "status",
            "county",
            "site",
            "grade level",
            "treatment urgency",
            "primary provider",
            "medical urgency note",
            "premedication",
            "SSN changed",
        ] {
            assert!(note.contains(expected), "missing {expected}: {note}");
        }
        assert!(!note.contains("111-22-3333"), "{note}");
        assert!(!note.contains("999-88-7777"), "{note}");
    }

    #[test]
    fn patient_note_change_note_names_fields_without_copying_note_text() {
        let before = PatientNote {
            pat_num: 4,
            medical: "before".into(),
            medical_company: "history".into(),
            ..Default::default()
        };
        let mut after = before.clone();
        after.medical = "after".into();
        after.ice_name = "Sam".into();
        after.set_shares_medication_history(true);
        after.pronoun = PronounPreferred::TheyThem;
        let description = patient_note_change_note(&before, &after);
        for expected in [
            "medical summary",
            "emergency contact",
            "eRx consent",
            "preferred pronoun",
        ] {
            assert!(description.contains(expected), "missing {expected}: {description}");
        }
        assert!(!description.contains("before"), "{description}");
        assert!(!description.contains("after"), "{description}");
        assert!(!description.contains("history"), "{description}");
    }

    #[test]
    fn appointment_history_action_round_trips_od_codes() {
        for action in AppointmentChangeAction::ALL {
            assert_eq!(AppointmentChangeAction::from_od(action.as_od()), action);
        }
    }

    #[test]
    fn restoring_a_snapshot_recreates_the_appointment() {
        let original = apt("2026-11-21 08:30", AppointmentStatus::UnschedList);
        let change = AppointmentChange::from_snapshot(&original, AppointmentChangeAction::Deleted);
        let restored = restore_appointment(&change);
        assert_eq!(restored.apt_datetime, original.apt_datetime);
        assert_eq!(restored.apt_status, original.apt_status);
        assert_eq!(restored.waitlist_status, 42);
    }
}

#[cfg(test)]
mod procedure_tests {
    use super::*;

    fn proc(pat_num: u32, apt_num: u32, tooth: &str, surf: &str, range: &str) -> Procedure {
        Procedure {
            pat_num,
            apt_num,
            tooth_num: tooth.into(),
            surf: surf.into(),
            tooth_range: range.into(),
            ..Default::default()
        }
    }

    #[test]
    fn validate_rejects_surface_without_tooth() {
        let p = proc(1, 0, "", "M", "");
        assert!(validate_procedure(&p).is_err());
    }

    #[test]
    fn validate_rejects_range_without_tooth() {
        let p = proc(1, 0, "", "", "14,15");
        assert!(validate_procedure(&p).is_err());
    }

    #[test]
    fn validate_rejects_single_surface_on_multi_tooth() {
        let p = proc(1, 0, "14,15", "M", "");
        assert!(validate_procedure(&p).is_err());
    }

    #[test]
    fn validate_accepts_valid_combinations() {
        assert!(validate_procedure(&proc(1, 0, "14", "M", "")).is_ok());
        assert!(validate_procedure(&proc(1, 0, "14", "", "14,15")).is_ok());
        assert!(validate_procedure(&proc(1, 0, "", "", "")).is_ok());
    }

    #[test]
    fn appointment_procedures_filters_and_sorts() {
        let mut p1 = proc(1, 5, "14", "", "");
        p1.proc_num = 1;
        p1.proc_date = chrono::NaiveDate::from_ymd_opt(2026, 1, 2).unwrap();
        let mut p2 = proc(1, 5, "15", "", "");
        p2.proc_num = 2;
        p2.proc_date = chrono::NaiveDate::from_ymd_opt(2026, 1, 1).unwrap();
        let mut p3 = proc(1, 0, "16", "", "");
        p3.proc_num = 3;
        let all = [p1, p2, p3];
        let attached = appointment_procedures(&all, 5);
        assert_eq!(attached.len(), 2);
        assert_eq!(attached[0].proc_num, 2); // sorted by date
        assert_eq!(attached[1].proc_num, 1);
    }
}

/// Validate procedure fields before an edit or insert.
///
/// OD does not enforce tooth/surface/range consistency at the database level,
/// but the chart UI should reject clearly invalid combinations: a surface or
/// range without a tooth, and a multi-character tooth number with a single
/// surface code.
pub fn validate_procedure(proc: &Procedure) -> Result<(), String> {
    let tooth = proc.tooth_num.trim();
    let surf = proc.surf.trim();
    let range = proc.tooth_range.trim();

    if !surf.is_empty() && tooth.is_empty() {
        return Err("A tooth number is required when surfaces are set.".into());
    }
    if !range.is_empty() && tooth.is_empty() {
        return Err("A tooth number is required when a tooth range is set.".into());
    }
    if !tooth.is_empty() && !surf.is_empty() && (tooth.contains(',') || tooth.contains(' ')) && surf.len() == 1 {
        return Err("Single-surface codes apply to one tooth; set the tooth range instead.".into());
    }
    Ok(())
}

/// Return the procedures attached to one appointment through
/// OD `procedurelog.AptNum`, ordered by procedure date.
pub fn appointment_procedures<'a>(
    procedures: &'a [Procedure],
    apt_num: Id,
) -> Vec<&'a Procedure> {
    let mut rows: Vec<&'a Procedure> = procedures
        .iter()
        .filter(|p| p.apt_num == apt_num)
        .collect();
    rows.sort_by(|a, b| a.proc_date.cmp(&b.proc_date).then(a.proc_num.cmp(&b.proc_num)));
    rows
}
