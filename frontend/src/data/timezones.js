// IANA timezone list organized by region for the Settings selector.
// Labels include the common abbreviation and approximate UTC offset so users
// can identify their zone without relying on timezone name knowledge.

export const TIMEZONE_GROUPS = [
  {
    group: 'América Latina — Caribe',
    zones: [
      { value: 'America/Bogota',        label: 'Colombia — Bogotá (COT, UTC-5)' },
      { value: 'America/Lima',           label: 'Perú — Lima (PET, UTC-5)' },
      { value: 'America/Guayaquil',      label: 'Ecuador — Guayaquil (ECT, UTC-5)' },
      { value: 'America/Panama',         label: 'Panamá (EST, UTC-5)' },
      { value: 'America/Havana',         label: 'Cuba — La Habana (CST, UTC-5/-4)' },
      { value: 'America/Santo_Domingo',  label: 'Rep. Dominicana (AST, UTC-4)' },
      { value: 'America/Puerto_Rico',    label: 'Puerto Rico (AST, UTC-4)' },
      { value: 'America/Caracas',        label: 'Venezuela — Caracas (VET, UTC-4)' },
      { value: 'America/La_Paz',         label: 'Bolivia — La Paz (BOT, UTC-4)' },
      { value: 'America/Manaus',         label: 'Brasil — Manaus (AMT, UTC-4)' },
      { value: 'America/Asuncion',       label: 'Paraguay — Asunción (PYT, UTC-4/-3)' },
      { value: 'America/Santiago',       label: 'Chile — Santiago (CLT, UTC-4/-3)' },
      { value: 'America/Sao_Paulo',      label: 'Brasil — São Paulo (BRT, UTC-3)' },
      { value: 'America/Montevideo',     label: 'Uruguay — Montevideo (UYT, UTC-3)' },
      { value: 'America/Argentina/Buenos_Aires', label: 'Argentina — Buenos Aires (ART, UTC-3)' },
    ],
  },
  {
    group: 'América Central',
    zones: [
      { value: 'America/Mexico_City',   label: 'México — Ciudad de México (CST, UTC-6)' },
      { value: 'America/Monterrey',     label: 'México — Monterrey (CST, UTC-6)' },
      { value: 'America/Guatemala',     label: 'Guatemala (CST, UTC-6)' },
      { value: 'America/Tegucigalpa',   label: 'Honduras — Tegucigalpa (CST, UTC-6)' },
      { value: 'America/Managua',       label: 'Nicaragua — Managua (CST, UTC-6)' },
      { value: 'America/El_Salvador',   label: 'El Salvador (CST, UTC-6)' },
      { value: 'America/Costa_Rica',    label: 'Costa Rica (CST, UTC-6)' },
      { value: 'America/Belize',        label: 'Belice (CST, UTC-6)' },
    ],
  },
  {
    group: 'América del Norte',
    zones: [
      { value: 'America/New_York',       label: 'EE. UU. — Nueva York / Miami (EST, UTC-5/-4)' },
      { value: 'America/Chicago',        label: 'EE. UU. — Chicago / Dallas (CST, UTC-6/-5)' },
      { value: 'America/Denver',         label: 'EE. UU. — Denver / Phoenix (MST, UTC-7/-6)' },
      { value: 'America/Los_Angeles',    label: 'EE. UU. — Los Ángeles / Seattle (PST, UTC-8/-7)' },
      { value: 'America/Toronto',        label: 'Canadá — Toronto (EST, UTC-5/-4)' },
      { value: 'America/Vancouver',      label: 'Canadá — Vancouver (PST, UTC-8/-7)' },
    ],
  },
  {
    group: 'Europa',
    zones: [
      { value: 'Europe/Madrid',    label: 'España — Madrid (CET, UTC+1/+2)' },
      { value: 'Europe/Lisbon',    label: 'Portugal — Lisboa (WET, UTC+0/+1)' },
      { value: 'Europe/London',    label: 'Reino Unido — Londres (GMT, UTC+0/+1)' },
      { value: 'Europe/Paris',     label: 'Francia — París (CET, UTC+1/+2)' },
      { value: 'Europe/Berlin',    label: 'Alemania — Berlín (CET, UTC+1/+2)' },
      { value: 'Europe/Rome',      label: 'Italia — Roma (CET, UTC+1/+2)' },
      { value: 'Europe/Amsterdam', label: 'Países Bajos — Ámsterdam (CET, UTC+1/+2)' },
    ],
  },
  {
    group: 'UTC',
    zones: [
      { value: 'UTC', label: 'UTC — Tiempo Universal Coordinado (UTC+0)' },
    ],
  },
];

// Flat list — useful for lookups and the search feature
export const TIMEZONES_FLAT = TIMEZONE_GROUPS.flatMap((g) => g.zones);

export const getTimezoneLabel = (value) =>
  TIMEZONES_FLAT.find((z) => z.value === value)?.label ?? value;
