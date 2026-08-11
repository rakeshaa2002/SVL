export function extractApiErrorMessage(error, fallback = 'Something went wrong') {
  const data = error?.response?.data

  // A timed-out or aborted request has no response body, so it would otherwise fall
  // through to the generic fallback and read as an ordinary server error.
  if (error?.code === 'ECONNABORTED' || error?.code === 'ETIMEDOUT') {
    return 'The server took too long to respond. Please try again.'
  }

  if (error?.request && !error?.response) {
    return 'Could not reach the server. Check your connection and try again.'
  }

  if (typeof data === 'string' && data.trim()) {
    return data.trim()
  }

  if (typeof data?.message === 'string' && data.message.trim()) {
    return data.message.trim()
  }

  if (typeof data?.error === 'string' && data.error.trim()) {
    return data.error.trim()
  }

  if (Array.isArray(data?.errors) && data.errors.length > 0) {
    const first = data.errors[0]
    if (typeof first === 'string' && first.trim()) {
      return first.trim()
    }
    if (typeof first?.defaultMessage === 'string' && first.defaultMessage.trim()) {
      return first.defaultMessage.trim()
    }
  }

  if (typeof error?.message === 'string' && error.message.trim()) {
    return error.message.trim()
  }

  return fallback
}
