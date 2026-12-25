export function applyNetworkStats(data, gameApi) {
  if (!data || !data.statsDB) return;
  gameApi.updateNetworkProfiles(data);
}
