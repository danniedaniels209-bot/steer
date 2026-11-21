// Release builds receive the deployment URL through their build environment.
module.exports = ({ config }) => {
  const explicit = process.env.STEER_UPDATES_URL;
  const base = process.env.EXPO_PUBLIC_API_URL;
  const endpoint = explicit || (base ? `${base.replace(/\/+$/, '')}/v1/updates/manifest` : undefined);
  if (!endpoint) {
    if (process.env.EAS_BUILD === 'true' || process.env.STEER_RELEASE_BUILD === '1') {
      throw new Error('Set STEER_UPDATES_URL or EXPO_PUBLIC_API_URL to the public HTTPS deployment before building.');
    }
    return { ...config, updates: { ...config.updates, enabled: false } };
  }
  const url = new URL(endpoint);
  // Local development (http://127.0.0.1, LAN addresses) never receives over-the-air updates: keep them off.
  if (url.protocol === 'http:' && !(process.env.EAS_BUILD === 'true' || process.env.STEER_RELEASE_BUILD === '1')) {
    return { ...config, updates: { ...config.updates, enabled: false } };
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.hash || url.search) {
    throw new Error('The updates URL must be a public HTTPS URL without credentials, query parameters, or fragments.');
  }
  return { ...config, updates: { ...config.updates, enabled: true, url: url.toString() } };
};
