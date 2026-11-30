const axios = require('axios');
const config = require('../config/env');

class AuthClient {
  constructor() {
    this.client = axios.create({
      baseURL: config.services.authUrl,
      timeout: 5000,
    });
  }

  async getUserByUsername(username) {
    const clean = encodeURIComponent(String(username || '').toLowerCase().trim());
    const res = await this.client.get(`/api/auth/internal/user/${clean}`);
    return res.data;
  }
}

module.exports = new AuthClient();
