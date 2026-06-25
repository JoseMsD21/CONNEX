'use strict';

// Fallback timezone used when the tenant provides an invalid or missing value
const FALLBACK_TIMEZONE = 'UTC';

/**
 * Returns the current hour, minute and day name in the given timezone.
 * Falls back to UTC when the timezone string is invalid or empty.
 *
 * @param {string} timezone - IANA timezone identifier (e.g. "America/Bogota")
 * @returns {{ hour: number, minute: number, day: string }}
 */
function getCurrentTimeInTimezone(timezone) {
  const safeTimezone = timezone && timezone.trim() ? timezone.trim() : FALLBACK_TIMEZONE;

  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: safeTimezone,
      hour: 'numeric',
      minute: 'numeric',
      weekday: 'long',
      hour12: false,
    });

    const parts = formatter.formatToParts(new Date());
    const get = (type) => parts.find((p) => p.type === type)?.value ?? '';

    return {
      hour: parseInt(get('hour'), 10),
      minute: parseInt(get('minute'), 10),
      day: get('weekday').toLowerCase(),
    };
  } catch {
    // Invalid timezone — warn and retry with UTC so callers always get a usable result
    console.warn(`businessHoursHelper: invalid timezone "${safeTimezone}", falling back to UTC`);
    return getCurrentTimeInTimezone(FALLBACK_TIMEZONE);
  }
}

/**
 * Returns true only when the day config exists and is explicitly enabled.
 *
 * @param {{ open: string|null, close: string|null, enabled: boolean }|null|undefined} dayConfig
 * @returns {boolean}
 */
function isDayEnabled(dayConfig) {
  return dayConfig?.enabled === true;
}

/**
 * Returns true when currentHour:currentMinute falls inside [open, close).
 * Supports overnight ranges (e.g. 22:00–06:00) by detecting when closeMinutes
 * is less than openMinutes and applying a two-segment check.
 * Returns false immediately if open or close is null/undefined.
 *
 * @param {number} currentHour
 * @param {number} currentMinute
 * @param {string|null} open  - "HH:MM"
 * @param {string|null} close - "HH:MM"
 * @returns {boolean}
 */
function isTimeInRange(currentHour, currentMinute, open, close) {
  if (!open || !close) return false;

  const [openHour, openMinute] = open.split(':').map(Number);
  const [closeHour, closeMinute] = close.split(':').map(Number);

  const currentMinutes = currentHour * 60 + currentMinute;
  const openMinutes = openHour * 60 + openMinute;
  const closeMinutes = closeHour * 60 + closeMinute;

  // Overnight range (e.g. 22:00–06:00): two segments across midnight
  if (closeMinutes < openMinutes) {
    return currentMinutes >= openMinutes || currentMinutes < closeMinutes;
  }

  return currentMinutes >= openMinutes && currentMinutes < closeMinutes;
}

/**
 * Determines whether the current moment is within the tenant's business hours.
 * Returns true (24/7 mode) when businessHours is null or undefined.
 *
 * @param {Object|null|undefined} businessHours - Map of day names to { open, close, enabled }
 * @param {string} timezone - IANA timezone identifier
 * @returns {boolean}
 */
function isWithinBusinessHours(businessHours, timezone) {
  // No config means the tenant operates around the clock
  if (businessHours == null) return true;

  const { hour, minute, day } = getCurrentTimeInTimezone(timezone);

  // Support both lowercase ("monday") and title-case ("Monday") keys
  const capitalizedDay = day.charAt(0).toUpperCase() + day.slice(1);
  const dayConfig = businessHours[day] ?? businessHours[capitalizedDay];

  // Day not present in config — treat as closed
  if (!dayConfig) return false;

  if (!isDayEnabled(dayConfig)) return false;

  return isTimeInRange(hour, minute, dayConfig.open, dayConfig.close);
}

module.exports = {
  getCurrentTimeInTimezone,
  isDayEnabled,
  isTimeInRange,
  isWithinBusinessHours,
};
