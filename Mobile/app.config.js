// Extends app.json per build profile.
//
// ALLOW_HTTP=true (set only by the "development" and "preview" profiles in eas.json) lets the app
// talk to a test server over plain http:// on the local network, e.g. http://192.168.1.20:8000.
// Production builds leave it unset, so Android keeps blocking unencrypted traffic and the app
// only works with an https:// server.
module.exports = ({ config }) => {
  const allowHttp = process.env.ALLOW_HTTP === "true";
  return {
    ...config,
    plugins: [
      ...config.plugins,
      ["expo-build-properties", { android: { usesCleartextTraffic: allowHttp } }],
    ],
  };
};
