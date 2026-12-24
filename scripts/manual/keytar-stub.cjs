// Lets the API start on a machine without a credential store, for the demo database of the
// manual only. The key is not secret: that database holds made-up data and is thrown away.
const Module = require('node:module')
const load = Module._extensions['.node']
Module._extensions['.node'] = (m, file) => {
  if (!file.includes('keytar')) return load(m, file)
  m.exports = {
    getPassword: async () => 'a'.repeat(64),
    setPassword: async () => undefined,
    deletePassword: async () => true,
  }
}
