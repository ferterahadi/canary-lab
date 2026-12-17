module.exports = function example(build, close) {
  try {
    return build()
  } finally {
    close()
  }
}
