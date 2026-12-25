const { runServer } = require('./backend/server');

if (require.main === module) void runServer();

module.exports = { runServer };
