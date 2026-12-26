// The router's drawer pulls these in, but the app has no drawer. Leaving them out keeps builds
// quick and the app small. Remove a line here before using that package.
const unused = { platforms: { android: null, ios: null } };

module.exports = {
  dependencies: {
    'react-native-gesture-handler': unused,
    'react-native-reanimated': unused,
    'react-native-worklets': unused,
  },
};
