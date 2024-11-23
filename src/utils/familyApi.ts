import axios from 'axios';

const API_BASE_URL = '/api/family';

export const createFamilyAccount = async (data: any) => {
  return axios.post(API_BASE_URL, data);
};

export const getFamilyAccount = async () => {
  return axios.get(API_BASE_URL);
};

export const updateFamilyAccount = async (data: any) => {
  return axios.put(API_BASE_URL, data);
};

export const deleteFamilyAccount = async () => {
  return axios.delete(API_BASE_URL);
};
