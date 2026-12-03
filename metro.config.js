const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const config = getDefaultConfig(__dirname);

// Docker nginx reaches Metro via service name web-dev:8081 (not 127.0.0.1).
config.server = { ...(config.server ?? {}), host: "0.0.0.0" };
config.watchFolders = [__dirname];

// Docker image build: persist transformed modules in a BuildKit cache mount so
// repeat `expo export` runs only re-transform files that actually changed.
if (process.env.METRO_CACHE_DIR) {
  try {
    const { FileStore } = require("metro-cache");
    config.cacheStores = [new FileStore({ root: process.env.METRO_CACHE_DIR })];
  } catch {
    // Fall back to Expo's default cache location.
  }
}

// Windows Docker bind mounts: native fs.watch fails; avoid Metro health-check + NativeWind race.
if (process.env.CHOKIDAR_USEPOLLING === "true" || process.env.METRO_DOCKER === "1") {
  config.watcher = {
    ...(config.watcher ?? {}),
    watchman: false,
    healthCheck: {
      enabled: false,
    },
  };
  config.maxWorkers = 2;
  config.server.reusePort = false;
}

module.exports = withNativeWind(config, { input: "./global.css" });
