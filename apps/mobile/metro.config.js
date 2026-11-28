const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, "../..");

const config = getDefaultConfig(projectRoot);

config.watchFolders = [monorepoRoot];
config.resolver.unstable_enableSymlinks = true;
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(monorepoRoot, "node_modules"),
];
config.resolver.extraNodeModules = {
  "@navateja/ui": path.resolve(monorepoRoot, "packages/ui"),
  "@navateja/api-contract": path.resolve(monorepoRoot, "packages/api-contract"),
  "@navateja/validation": path.resolve(monorepoRoot, "packages/validation"),
};

module.exports = config;
