import axios from 'axios';

const API_BASE_URL = '/api/individual';

export const createIndividualAccount = async (data: any) => {
  return axios.post(API_BASE_URL, data);
};

export const getIndividualAccount = async () => {
  return axios.get(API_BASE_URL);
};

export const updateIndividualAccount = async (data: any) => {
  return axios.put(API_BASE_URL, data);
};

export const deleteIndividualAccount = async () => {
  return axios.delete(API_BASE_URL);
};
