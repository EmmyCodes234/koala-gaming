const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const config = getDefaultConfig(projectRoot);

// Keep Metro scoped to the mobile app (nested inside the web repo).
config.watchFolders = [projectRoot];
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, 'node_modules')];
config.resolver.disableHierarchicalLookup = true;
const parentModules = path.resolve(projectRoot, '..', 'node_modules');
const esc = (s) => s.replace(/[\\\/]/g, '[\\\\/]');
config.resolver.blockList = [new RegExp(`^${esc(parentModules)}[\\\\/].*`)];
// Limit workers to avoid WASM flow-parser OOM on Windows.
config.maxWorkers = 2;

module.exports = config;
