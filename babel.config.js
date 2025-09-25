// babel.config.js
module.exports = function(api) {
  api.cache(true);
  
  return {
    presets: [
      ['babel-preset-expo', {
        // Disable reanimated plugin to fix worklets issue
        reanimated: false
      }]
    ],
    plugins: [
      // Add react-native-dotenv if you're using environment variables
      // 'module:react-native-dotenv'
    ]
  };
};