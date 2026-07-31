import api from '../utils/api';

export async function getPaymentReport() {
  try {
    const response = await api.get('/api/payments/report');
    return Array.isArray(response?.data) ? response.data : [];
  } catch (error) {
    console.error("Error fetching payment report from backend:", error);
    return null;
  }
}
