import { appStorage as localStorage } from "../../utils/secureLocalStorageInit";
import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axiosInstance, { clearAuth, isUserActive } from "./AxiosInstance";

const CUSTOMER_KEY = "customer";
const JSON_HEADERS = { "Content-Type": "application/json" };

/* ─────────────────────────────────────────────
   Storage and response helpers
───────────────────────────────────────────── */
const clearStorage = () => {
  for (const key of [CUSTOMER_KEY, "user", "loginTime", "lastActivityTimestamp"]) {
    try { localStorage.removeItem(key); } catch { /* storage may be unavailable */ }
  }
};

const loadFromStorage = () => {
  try {
    const raw = localStorage.getItem(CUSTOMER_KEY);
    if (!raw) return null;
    if (typeof raw === "object") {
      return raw.contactNumber || raw.customerAccountNumber || raw.accessToken ? raw : null;
    }
    if (["[object Object]", "undefined", "null"].includes(raw)) {
      localStorage.removeItem(CUSTOMER_KEY);
      return null;
    }
    let parsed = JSON.parse(raw);
    if (typeof parsed === "string") parsed = JSON.parse(parsed);
    if (!parsed || typeof parsed !== "object") return null;
    return parsed.contactNumber || parsed.customerAccountNumber || parsed.accessToken ? parsed : null;
  } catch {
    try { localStorage.removeItem(CUSTOMER_KEY); } catch { /* ignore */ }
    return null;
  }
};

const saveToStorage = (customer) => {
  if (!customer) return clearStorage();
  try {
    localStorage.setItem(CUSTOMER_KEY, JSON.stringify({ ...customer, lastUpdated: Date.now() }));
  } catch {
    try { localStorage.setItem(CUSTOMER_KEY, customer); } catch { /* ignore storage errors */ }
  }
};

const parseData = (data) => {
  if (typeof data !== "string") return data;
  try { return JSON.parse(data); } catch { return data; }
};

const errorMessage = (error, fallback) =>
  error?.response?.data?.message ||
  error?.response?.data?.ResponseMessage ||
  error?.message ||
  fallback;

const validateCustomerData = (data) =>
  Boolean(data && typeof data === "object" && typeof data.contactNumber === "string" && data.contactNumber.trim());

const isTokenExpired = (token) => {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return false;
    const payload = JSON.parse(atob(parts[1]));
    return payload.exp ? Date.now() > payload.exp * 1000 : false;
  } catch { return false; }
};

const hasValidAuth = (data) =>
  Boolean(data?.accessToken && typeof data.accessToken === "string" && data.accessToken.trim() && !isTokenExpired(data.accessToken) && validateCustomerData(data));

/* ─────────────────────────────────────────────
   Lambda/backend request helpers
   AxiosInstance baseURL must be the API Gateway/Lambda invoke URL.
   The Lambda endpoint is passed as the `endpoint` query parameter.
───────────────────────────────────────────── */
const callBackend = async ({ endpoint, method = "GET", data, extraParams = {}, headers = {} }) => {
  const config = {
    method,
    url: "/",
    params: { endpoint, ...extraParams },
    headers: { ...headers },
  };
  if (data !== undefined) config.data = data;
  return axiosInstance(config);
};

const buildAuthHeaders = (providedToken = null) => {
  const stored = loadFromStorage();
  const token = providedToken || stored?.accessToken;
  const headers = { ...JSON_HEADERS };
  if (typeof token === "string" && token.trim()) headers.Authorization = `Bearer ${token}`;
  return headers;
};

const forceLogout = (dispatch) => {
  clearStorage();
  clearAuth();
  dispatch?.({ type: "customer/logoutCustomer" });
};

const refreshCustomerToken = async (refreshToken) => {
  const res = await callBackend({
    endpoint: "/Users/CustomerRefreshToken",
    method: "POST",
    data: { refreshToken },
    headers: JSON_HEADERS,
  });
  const data = parseData(res.data);
  if (res.status < 200 || res.status >= 300 || data?.response?.responseCode !== "1") {
    throw new Error(data?.response?.responseMessage || "Token refresh failed.");
  }
  return data;
};

let refreshPromise = null;
const silentTokenRefresh = async (dispatch) => {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const refreshToken = loadFromStorage()?.refreshToken;
      if (!refreshToken) { forceLogout(dispatch); return null; }
      const refreshed = await refreshCustomerToken(refreshToken);
      const tokens = {
        accessToken: refreshed.accessToken,
        refreshToken: refreshed.refreshToken || refreshToken,
      };
      dispatch?.({ type: "customer/updateToken", payload: tokens });
      return tokens.accessToken;
    } catch {
      forceLogout(dispatch);
      return null;
    } finally { refreshPromise = null; }
  })();
  return refreshPromise;
};

const requestWithAutoRefresh = async ({
  endpoint, method = "GET", data, extraParams = {}, providedToken = null, dispatch = null,
}) => {
  let headers = buildAuthHeaders(providedToken);
  try {
    return await callBackend({ endpoint, method, data, extraParams, headers });
  } catch (error) {
    if (error?.response?.status !== 401) throw error;
  }

  if (!isUserActive()) {
    forceLogout(dispatch);
    throw new Error("SESSION_EXPIRED");
  }
  const newAccessToken = await silentTokenRefresh(dispatch);
  if (!newAccessToken) {
    forceLogout(dispatch);
    throw new Error("SESSION_EXPIRED");
  }
  headers = buildAuthHeaders(newAccessToken);
  try {
    return await callBackend({ endpoint, method, data, extraParams, headers });
  } catch (error) {
    if (error?.response?.status === 401) {
      forceLogout(dispatch);
      throw new Error("SESSION_EXPIRED");
    }
    throw error;
  }
};

const rejectApiError = (data, status, fallback) => ({
  message: data?.ResponseMessage || data?.response?.responseMessage || data?.message || fallback,
  responseCode: String(data?.ResponseCode || data?.response?.responseCode || status || 0),
});

/* ─────────────────────────────────────────────
   Customer auth and profile thunks
───────────────────────────────────────────── */
export const createCustomer = createAsyncThunk(
  "customer/createCustomer",
  async (customerData, { rejectWithValue }) => {
    try {
      if (!validateCustomerData(customerData)) {
        return rejectWithValue({ message: "Invalid customer data.", responseCode: "0" });
      }
      const res = await callBackend({ endpoint: "/Users/Customer-Post", method: "POST", data: customerData, headers: JSON_HEADERS });
      const data = parseData(res.data);
      if (res.status < 200 || res.status >= 300) return rejectWithValue(rejectApiError(data, res.status, "Registration failed."));
      return data;
    } catch (error) {
      return rejectWithValue({ message: errorMessage(error, "Registration failed."), responseCode: String(error?.response?.status || 0) });
    }
  }
);

export const loginCustomer = createAsyncThunk(
  "customer/loginCustomer",
  async ({ contactNumber, password }, { dispatch, rejectWithValue }) => {
    try {
      if (!contactNumber || !password) return rejectWithValue({ message: "Contact number and password are required.", responseCode: "0" });
      const res = await callBackend({
        endpoint: "/Users/CustomerLogin", method: "POST",
        data: { contactNumber, password, FullName: "N/A" }, headers: JSON_HEADERS,
      });
      const data = parseData(res.data);
      if (res.status < 200 || res.status >= 300 || data?.response?.responseCode !== "1") {
        return rejectWithValue(rejectApiError(data, res.status, "Login failed."));
      }
      const session = {
        contactNumber,
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        loginStatus: true,
        isAuthenticated: true,
        loginTime: Date.now(),
      };
      saveToStorage(session);
      try {
        const profile = await dispatch(getCustomerById({ contactNumber, accessToken: data.accessToken })).unwrap();
        const merged = { ...profile, ...session };
        saveToStorage(merged);
        return merged;
      } catch { return session; }
    } catch (error) {
      return rejectWithValue({ message: errorMessage(error, "Login failed."), responseCode: String(error?.response?.status || 0) });
    }
  }
);

export const fetchCustomers = createAsyncThunk(
  "customer/fetchCustomers",
  async (_, { rejectWithValue, dispatch }) => {
    try {
      const res = await requestWithAutoRefresh({ endpoint: "/Users/Customer-Get", dispatch });
      const data = parseData(res.data);
      if (res.status < 200 || res.status >= 300) return rejectWithValue(rejectApiError(data, res.status, "Failed to fetch customers."));
      return Array.isArray(data) ? data : [data].filter(Boolean);
    } catch (error) {
      return rejectWithValue({ message: errorMessage(error, "Failed to fetch customers."), responseCode: error.message === "SESSION_EXPIRED" ? "401" : "0" });
    }
  }
);

export const getCustomerById = createAsyncThunk(
  "customer/getCustomerById",
  async ({ contactNumber, accessToken = null }, { rejectWithValue, dispatch }) => {
    try {
      const res = await requestWithAutoRefresh({
        endpoint: "/Users/GetCustomerById", extraParams: { contactNumber }, providedToken: accessToken, dispatch,
      });
      const data = parseData(res.data);
      if (res.status < 200 || res.status >= 300) return rejectWithValue(rejectApiError(data, res.status, "Failed to get customer."));
      return Array.isArray(data) ? data[0] : data;
    } catch (error) {
      return rejectWithValue({ message: errorMessage(error, "Failed to get customer."), responseCode: error.message === "SESSION_EXPIRED" ? "401" : String(error?.response?.status || 0) });
    }
  }
);

export const updateCustomerPassword = createAsyncThunk(
  "customer/updateCustomerPassword",
  async ({ contactNumber, oldPassword, newPassword }, { rejectWithValue, dispatch }) => {
    try {
      const res = await requestWithAutoRefresh({
        endpoint: "/Users/UpdateCustomerPasswordByContact", method: "POST",
        data: {
          contactNumber,
          oldPassword: typeof oldPassword === "string" ? oldPassword : "",
          newPassword,
        },
        dispatch,
      });
      const data = parseData(res.data);
      if (res.status < 200 || res.status >= 300 || data?.ResponseCode !== "1") return rejectWithValue(rejectApiError(data, res.status, "Password update failed."));
      return data;
    } catch (error) {
      return rejectWithValue({ message: errorMessage(error, "Password update failed."), responseCode: error.message === "SESSION_EXPIRED" ? "401" : String(error?.response?.status || 0) });
    }
  }
);

export const updateAccountStatus = createAsyncThunk(
  "customer/updateAccountStatus",
  async (_, { getState, rejectWithValue, dispatch }) => {
    try {
      const customer = getState().customer.currentCustomer;
      if (!customer?.customerAccountNumber) return rejectWithValue({ message: "Customer account number is missing." });
      const res = await requestWithAutoRefresh({
        endpoint: "/Users/Customer-Status", method: "POST",
        data: { accountNumber: customer.customerAccountNumber, accountStatus: "0" }, dispatch,
      });
      const data = parseData(res.data);
      if (res.status < 200 || res.status >= 300) return rejectWithValue(rejectApiError(data, res.status, "Account update failed."));
      clearStorage();
      return data;
    } catch (error) {
      return rejectWithValue({ message: errorMessage(error, "Account update failed."), responseCode: error.message === "SESSION_EXPIRED" ? "401" : String(error?.response?.status || 0) });
    }
  }
);

/* ─────────────────────────────────────────────
   Password-reset OTP thunks
   Lambda routes: /Payment/Send-MoMo-OTP and /Payment/Verify-MoMo-OTP
───────────────────────────────────────────── */
export const sendCustomerPasswordResetOtp = createAsyncThunk(
  "customer/sendCustomerPasswordResetOtp",
  async ({ msisdn }, { rejectWithValue }) => {
    try {
      if (!msisdn) return rejectWithValue({ message: "A Ghana mobile number is required." });
      const res = await callBackend({
        endpoint: "/Payment/Send-MoMo-OTP", method: "POST",
        data: { msisdn }, headers: JSON_HEADERS,
      });
      const data = parseData(res.data);
      if (res.status < 200 || res.status >= 300 || !data?.success || !data?.otpToken) {
        return rejectWithValue(rejectApiError(data, res.status, "Could not send the OTP."));
      }
      return data;
    } catch (error) {
      return rejectWithValue({ message: errorMessage(error, "Could not send the OTP."), responseCode: String(error?.response?.status || 0) });
    }
  }
);

export const verifyCustomerPasswordResetOtp = createAsyncThunk(
  "customer/verifyCustomerPasswordResetOtp",
  async ({ msisdn, code, otpToken }, { rejectWithValue }) => {
    try {
      if (!msisdn || !/^\d{6}$/.test(String(code || "")) || !otpToken) {
        return rejectWithValue({ message: "A valid Ghana number, six-digit OTP, and OTP token are required." });
      }
      const res = await callBackend({
        endpoint: "/Payment/Verify-MoMo-OTP", method: "POST",
        data: { msisdn, code: String(code), otpToken }, headers: JSON_HEADERS,
      });
      const data = parseData(res.data);
      if (res.status < 200 || res.status >= 300 || !data?.success || !data?.verified) {
        return rejectWithValue(rejectApiError(data, res.status, "The OTP is invalid or expired."));
      }
      return data;
    } catch (error) {
      return rejectWithValue({ message: errorMessage(error, "OTP verification failed."), responseCode: String(error?.response?.status || 0) });
    }
  }
);

export const forgotPassword = createAsyncThunk(
  "customer/forgotPassword",
  async ({ contactNumber, email }, { rejectWithValue }) => {
    try {
      const res = await callBackend({
        endpoint: "/Users/ForgotPassword", method: "POST",
        data: { contactNumber, email }, headers: JSON_HEADERS,
      });
      const data = parseData(res.data);
      if (res.status < 200 || res.status >= 300 || data?.ResponseCode !== "1") return rejectWithValue(rejectApiError(data, res.status, "Forgot-password request failed."));
      return data;
    } catch (error) {
      return rejectWithValue({ message: errorMessage(error, "Forgot-password request failed."), responseCode: String(error?.response?.status || 0) });
    }
  }
);

/*
 * Password update by contact number.
 * For a forgotten-password reset, oldPassword is deliberately sent as an empty
 * STRING because the API requires the property but does not require the current password.
 */
export const resetPassword = createAsyncThunk(
  "customer/resetPassword",
  async ({ contactNumber, newPassword }, { rejectWithValue }) => {
    try {
      if (!contactNumber || typeof newPassword !== "string" || !newPassword) {
        return rejectWithValue({ message: "Contact number and new password are required." });
      }
      const res = await callBackend({
        endpoint: "/Users/UpdateCustomerPasswordByContact", method: "POST",
        data: { contactNumber, oldPassword: "", newPassword },
        headers: JSON_HEADERS,
      });
      const data = parseData(res.data);
      const responseCode = data?.ResponseCode ?? data?.response?.responseCode;
      if (res.status < 200 || res.status >= 300 || (responseCode != null && String(responseCode) !== "1")) {
        return rejectWithValue(rejectApiError(data, res.status, "Password reset failed."));
      }
      return data;
    } catch (error) {
      return rejectWithValue({ message: errorMessage(error, "Password reset failed."), responseCode: String(error?.response?.status || 0) });
    }
  }
);

export const validateSession = createAsyncThunk(
  "customer/validateSession",
  async (_, { getState, dispatch, rejectWithValue }) => {
    const state = getState().customer;
    if (!state?.isAuthenticated || !state?.currentCustomer) return rejectWithValue({ message: "Not authenticated.", responseCode: "401" });
    const { contactNumber, accessToken } = state.currentCustomer;
    try {
      const res = await requestWithAutoRefresh({
        endpoint: "/Users/GetCustomerById", extraParams: { contactNumber }, providedToken: accessToken, dispatch,
      });
      const data = parseData(res.data);
      if (res.status < 200 || res.status >= 300) return rejectWithValue({ message: "Session invalid.", responseCode: "401" });
      return Array.isArray(data) ? data[0] : data;
    } catch (error) {
      return rejectWithValue({ message: errorMessage(error, "Session invalid."), responseCode: error.message === "SESSION_EXPIRED" ? "401" : "0" });
    }
  }
);

/* ─────────────────────────────────────────────
   Slice and reducers
───────────────────────────────────────────── */
const hydrated = loadFromStorage();
const isAuthed = hasValidAuth(hydrated);
if (hydrated && !isAuthed) clearStorage();

const initialState = {
  currentCustomer: isAuthed ? hydrated : null,
  currentCustomerDetails: isAuthed ? hydrated : null,
  customerList: [],
  loading: false,
  error: null,
  isAuthenticated: isAuthed,
};

const customerSlice = createSlice({
  name: "customer",
  initialState,
  reducers: {
    logoutCustomer: (state) => {
      state.currentCustomer = null;
      state.currentCustomerDetails = null;
      state.customerList = [];
      state.loading = false;
      state.error = null;
      state.isAuthenticated = false;
      clearStorage();
    },
    setCurrentCustomer: (state, action) => {
      const customer = action.payload;
      if (hasValidAuth(customer)) {
        state.currentCustomer = customer;
        state.currentCustomerDetails = customer;
        state.isAuthenticated = true;
        saveToStorage(customer);
      } else {
        state.currentCustomer = null;
        state.currentCustomerDetails = null;
        state.isAuthenticated = false;
        clearStorage();
      }
    },
    clearError: (state) => { state.error = null; },
    updateToken: (state, action) => {
      if (state.currentCustomer && state.isAuthenticated && action.payload?.accessToken && action.payload?.refreshToken) {
        const updated = { ...state.currentCustomer, ...action.payload, lastTokenRefresh: Date.now() };
        state.currentCustomer = updated;
        state.currentCustomerDetails = updated;
        saveToStorage(updated);
      }
    },
    syncWithStorage: (state) => {
      const stored = loadFromStorage();
      if (hasValidAuth(stored)) {
        state.currentCustomer = stored;
        state.currentCustomerDetails = stored;
        state.isAuthenticated = true;
      } else {
        state.currentCustomer = null;
        state.currentCustomerDetails = null;
        state.isAuthenticated = false;
        clearStorage();
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(createCustomer.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(createCustomer.fulfilled, (state) => { state.loading = false; state.error = null; })
      .addCase(createCustomer.rejected, (state, action) => { state.loading = false; state.error = action.payload?.message || "Registration failed."; })

      .addCase(loginCustomer.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(loginCustomer.fulfilled, (state, action) => {
        state.loading = false; state.error = null;
        if (action.payload?.requiresPasswordChange) {
          state.currentCustomer = null; state.currentCustomerDetails = null; state.isAuthenticated = false; return;
        }
        if (hasValidAuth(action.payload)) {
          state.currentCustomer = action.payload; state.currentCustomerDetails = action.payload; state.isAuthenticated = true;
        } else {
          state.currentCustomer = null; state.currentCustomerDetails = null; state.isAuthenticated = false; clearStorage();
        }
      })
      .addCase(loginCustomer.rejected, (state, action) => {
        state.loading = false; state.error = action.payload?.message || "Login failed.";
        state.currentCustomer = null; state.currentCustomerDetails = null; state.isAuthenticated = false; clearStorage();
      })

      .addCase(fetchCustomers.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(fetchCustomers.fulfilled, (state, action) => { state.loading = false; state.customerList = Array.isArray(action.payload) ? action.payload : []; })
      .addCase(fetchCustomers.rejected, (state, action) => {
        state.loading = false; state.error = action.payload?.message || "Failed to fetch customers.";
        if (action.payload?.responseCode === "401") { state.currentCustomer = null; state.currentCustomerDetails = null; state.isAuthenticated = false; clearStorage(); }
      })

      .addCase(getCustomerById.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(getCustomerById.fulfilled, (state, action) => { state.loading = false; if (validateCustomerData(action.payload)) state.currentCustomerDetails = action.payload; })
      .addCase(getCustomerById.rejected, (state, action) => {
        state.loading = false; state.error = action.payload?.message || "Failed to get customer.";
        if (action.payload?.responseCode === "401") { state.currentCustomer = null; state.currentCustomerDetails = null; state.isAuthenticated = false; clearStorage(); }
      })

      .addCase(updateCustomerPassword.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(updateCustomerPassword.fulfilled, (state) => {
        state.loading = false;
        if (state.currentCustomer) {
          const updated = { ...state.currentCustomer, lastPasswordChange: Date.now() };
          state.currentCustomer = updated; state.currentCustomerDetails = updated; saveToStorage(updated);
        }
      })
      .addCase(updateCustomerPassword.rejected, (state, action) => {
        state.loading = false; state.error = action.payload?.message || "Password update failed.";
        if (action.payload?.responseCode === "401") { state.currentCustomer = null; state.currentCustomerDetails = null; state.isAuthenticated = false; clearStorage(); }
      })

      .addCase(updateAccountStatus.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(updateAccountStatus.fulfilled, (state) => {
        state.loading = false; state.currentCustomer = null; state.currentCustomerDetails = null; state.customerList = []; state.isAuthenticated = false; clearStorage();
      })
      .addCase(updateAccountStatus.rejected, (state, action) => { state.loading = false; state.error = action.payload?.message || "Account update failed."; })

      .addCase(sendCustomerPasswordResetOtp.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(sendCustomerPasswordResetOtp.fulfilled, (state) => { state.loading = false; })
      .addCase(sendCustomerPasswordResetOtp.rejected, (state, action) => { state.loading = false; state.error = action.payload?.message || "Could not send OTP."; })
      .addCase(verifyCustomerPasswordResetOtp.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(verifyCustomerPasswordResetOtp.fulfilled, (state) => { state.loading = false; })
      .addCase(verifyCustomerPasswordResetOtp.rejected, (state, action) => { state.loading = false; state.error = action.payload?.message || "OTP verification failed."; })

      .addCase(forgotPassword.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(forgotPassword.fulfilled, (state) => { state.loading = false; })
      .addCase(forgotPassword.rejected, (state, action) => { state.loading = false; state.error = action.payload?.message || "Forgot-password request failed."; })
      .addCase(resetPassword.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(resetPassword.fulfilled, (state) => { state.loading = false; })
      .addCase(resetPassword.rejected, (state, action) => { state.loading = false; state.error = action.payload?.message || "Password reset failed."; })

      .addCase(validateSession.pending, (state) => { state.loading = true; })
      .addCase(validateSession.fulfilled, (state, action) => {
        state.loading = false;
        const merged = { ...state.currentCustomer, ...action.payload };
        if (hasValidAuth(merged)) {
          state.currentCustomer = merged; state.currentCustomerDetails = action.payload; state.isAuthenticated = true; saveToStorage(merged);
        }
      })
      .addCase(validateSession.rejected, (state, action) => {
        state.loading = false;
        if (action.payload?.responseCode === "401" || action.payload?.responseCode === "0") {
          state.currentCustomer = null; state.currentCustomerDetails = null; state.isAuthenticated = false; clearStorage();
        }
      });
  },
});

export const { logoutCustomer, setCurrentCustomer, clearError, updateToken, syncWithStorage } = customerSlice.actions;
export { silentTokenRefresh, loadFromStorage, saveToStorage, clearStorage, validateCustomerData, hasValidAuth };
export default customerSlice.reducer;
