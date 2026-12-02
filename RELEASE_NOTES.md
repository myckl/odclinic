# odclinic Wave 6 release notes

## Summary
Wave 6 packages the optimized release build of odclinic (Open Dental 24_3
open-source port) with all Wave 0–5 work integrated.

## Highlights
- Plug-and-play MySQL compatibility with strict schema and deny-OD-writes defaults.
- Full patient editor parity, medical/ICE/pronoun parity, contact & preferences,
  and employment/school/ward demographics behind default-on feature toggles.
- Clinical record editing, prescriptions, procedures, treatment plans, billing,
  payment plans, reports, scheduling board, recalls/ASAP, collections, forms.
- UI polish: softer spacing, larger radii, window shadows.
- Full shell redesign: deep blue-green navigation spine, saffron attention
  accent, active-patient context card and wider workspace rail.

## Package contents
- `odclinic.exe` — release binary
- `README.md` — project documentation
- `run_mysql_live.ps1` — live MySQL verification runner

## Verification
- `cargo build --release --workspace`: success
- `cargo test --workspace`: all unit tests pass
- `run_mysql_live.ps1`: 52/52 pass
- `git diff --check`: clean

## Notes
- Requires a MySQL/MariaDB demo database (OD 24_3 schema).
- Set `ODCLINIC_DB_URL` or provide a stored credential; OD writes require
  `ODCLINIC_ALLOW_OD_WRITES=1`.
- Feature toggles live in `%APPDATA%\odclinic\settings.txt`.
