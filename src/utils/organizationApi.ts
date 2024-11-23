import axios from 'axios';

const API_BASE_URL = '/api/organization';

export const createOrganizationAccount = async (data: any) => {
  return axios.post(API_BASE_URL, data);
};

export const getOrganizationAccount = async () => {
  return axios.get(API_BASE_URL);
};

export const updateOrganizationAccount = async (data: any) => {
  return axios.put(API_BASE_URL, data);
};

export const deleteOrganizationAccount = async () => {
  return axios.delete(API_BASE_URL);
};
