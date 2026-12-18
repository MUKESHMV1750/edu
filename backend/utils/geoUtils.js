/**
 * Haversine formula to compute distance in meters between two GPS coordinates.
 */
function calculateDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000; // Earth radius in meters
  const toRad = (deg) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

function validateGeofence(studentLat, studentLng, targetLat, targetLng, radiusMeters) {
  if (
    typeof studentLat !== 'number' || typeof studentLng !== 'number' ||
    !Number.isFinite(studentLat) || !Number.isFinite(studentLng)
  ) {
    return { valid: false, distanceMeters: null, reason: 'Invalid GPS coordinates provided' };
  }

  if (
    typeof targetLat !== 'number' || typeof targetLng !== 'number' ||
    !Number.isFinite(targetLat) || !Number.isFinite(targetLng) ||
    typeof radiusMeters !== 'number' || !Number.isFinite(radiusMeters) || radiusMeters <= 0
  ) {
    return { valid: false, distanceMeters: null, reason: 'Session classroom GPS coordinates or radius are invalid' };
  }

  // Reject impossible coordinates
  if (
    studentLat < -90 || studentLat > 90 || studentLng < -180 || studentLng > 180 ||
    targetLat < -90 || targetLat > 90 || targetLng < -180 || targetLng > 180
  ) {
    return { valid: false, distanceMeters: null, reason: 'Out-of-range GPS coordinates' };
  }

  const distanceMeters = calculateDistanceMeters(studentLat, studentLng, targetLat, targetLng);
  const valid = distanceMeters <= radiusMeters;

  return {
    valid,
    distanceMeters,
    radiusMeters,
    reason: valid
      ? `Inside authorized geofence (${distanceMeters}m <= ${radiusMeters}m)`
      : `Outside authorized classroom geofence (${distanceMeters}m > ${radiusMeters}m)`,
  };
}

module.exports = {
  calculateDistanceMeters,
  validateGeofence,
};
