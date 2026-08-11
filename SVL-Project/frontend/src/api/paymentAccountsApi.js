import api from '../utils/api'

export async function getPaymentAccounts() {
  const response = await api.get('/api/payment-accounts')
  return Array.isArray(response?.data) ? response.data : []
}

export async function createPaymentAccount(payload) {
  const response = await api.post('/api/payment-accounts', payload)
  return response?.data || {}
}

export async function updatePaymentAccount(id, payload) {
  const response = await api.put(`/api/payment-accounts/${id}`, payload)
  return response?.data || {}
}

export async function deletePaymentAccount(id) {
  await api.delete(`/api/payment-accounts/${id}`)
}
