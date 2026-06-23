import apiClient from './api';

// Days of the week in the order they appear in the UI and expected by the backend.
// Keys are the English day names that the backend stores in the businessHours JSON.
const ORDERED_DAY_KEYS = [
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
];

// Default schedule: Mon–Fri 08:00–18:00 enabled; Sat–Sun disabled.
const DEFAULT_BUSINESS_HOURS = ORDERED_DAY_KEYS.reduce((acc, day) => {
  const isWeekday = !['saturday', 'sunday'].includes(day);
  acc[day] = { enabled: isWeekday, open: '08:00', close: '18:00' };
  return acc;
}, {});

const DEFAULT_TIMEZONE = 'America/Bogota';
const DEFAULT_AFTER_HOURS_MESSAGE = '';

/**
 * Normalizes the businessHours value from the API response.
 * The backend stores it as a JSON string; this function parses it
 * and fills in any missing days with sensible defaults.
 */
function parseBusinessHours(rawValue) {
  if (!rawValue) return { ...DEFAULT_BUSINESS_HOURS };
  try {
    const parsed = typeof rawValue === 'string' ? JSON.parse(rawValue) : rawValue;
    return ORDERED_DAY_KEYS.reduce((acc, day) => {
      acc[day] = parsed[day] ?? DEFAULT_BUSINESS_HOURS[day];
      return acc;
    }, {});
  } catch {
    return { ...DEFAULT_BUSINESS_HOURS };
  }
}

const businessHoursService = {
  /**
   * Fetches the tenant's assignment config and extracts the business-hours fields.
   * Returns { businessHours, timezone, afterHoursMessage }.
   */
  async getBusinessHoursConfig(tenantId) {
    const res = await apiClient.get(`/tenants/${tenantId}/assignment-config`);
    return {
      businessHours:     parseBusinessHours(res.businessHours),
      timezone:          res.timezone          ?? DEFAULT_TIMEZONE,
      afterHoursMessage: res.afterHoursMessage ?? DEFAULT_AFTER_HOURS_MESSAGE,
    };
  },

  /**
   * Persists business-hours fields via the assignment-config PUT endpoint.
   * businessHours is serialized to JSON string because the column is NVarChar(MAX).
   */
  async saveBusinessHoursConfig(tenantId, { businessHours, timezone, afterHoursMessage }) {
    const res = await apiClient.put(`/tenants/${tenantId}/assignment-config`, {
      businessHours:     JSON.stringify(businessHours),
      timezone,
      afterHoursMessage,
    });
    return res;
  },
};

export { ORDERED_DAY_KEYS, DEFAULT_BUSINESS_HOURS, DEFAULT_TIMEZONE };
export default businessHoursService;
