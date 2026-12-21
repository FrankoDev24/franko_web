// src/Redux/Slice/paymentSlice.js
import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axiosInstance from "./AxiosInstance";

/*
 * ⚠️ SECURITY — PSP / COMPANY_CODE ARE SERVER-SIDE ONLY.
 *
 * The PSP number and the company code used in the PSP transactions report
 * are secrets that live ONLY in the payment Lambda's environment variables
 * (process.env.PSP / process.env.COMPANY_CODE). The Lambda injects them
 * when it calls Transflow.
 *
 * NEVER send them from the browser (the old code passed them as query
 * params: `params: { ..., PSP }` / `CompanyCode`). Anything sent from here
 * is visible to anyone in DevTools → Network tab (request URL), in logs,
 * and inside the shipped JS bundle — and a caller could tamper with it.
 *
 * This file therefore sends neither value. If you ever need to change the
 * PSP or company code, change the Lambda environment variables only.
 */
const LAMBDA_TARGET = "payment";

export const CUSTOMER_SERVICE_ASSISTANCE_MSG =
  "Please contact our customer service for assistance on 024 642 2338 or 030 222 5651.";

// Helper: map error
const toErrorPayload = (error, fallback) => {
  const server =
    error.response?.data?.message ??
    error.response?.data?.responseMessage ??
    (typeof error.response?.data === "string"
      ? error.response.data
      : null);
  const resolved = server || error.message || fallback;
  if (!resolved || /payment request failed/i.test(String(resolved))) {
    return fallback || CUSTOMER_SERVICE_ASSISTANCE_MSG;
  }
  return resolved;
};

// ==================== ASYNC THUNKS ====================

// 0️⃣A Send Mobile Money SMS OTP (SMS provider URL & API key hidden in Lambda)
export const sendMoMoOtp = createAsyncThunk(
  "payment/sendMoMoOtp",
  async ({ msisdn }, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.post(
        "",
        { msisdn },
        {
          params: {
            endpoint: "/Payment/Send-MoMo-OTP",
            target: LAMBDA_TARGET,
          },
        }
      );
      return response.data;
    } catch (error) {
      return rejectWithValue({
        message: toErrorPayload(error, "Failed to send OTP verification SMS"),
        retryAfterSeconds: error.response?.data?.retryAfterSeconds || 0,
        status: error.response?.status || 0,
      });
    }
  }
);

// 0️⃣B Verify Mobile Money SMS OTP (passes stateless otpToken + otpTokens so verification works across Lambda containers)
export const verifyMoMoOtp = createAsyncThunk(
  "payment/verifyMoMoOtp",
  async ({ msisdn, code, otpToken, otpTokens }, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.post(
        "",
        { msisdn, code, otpToken, otpTokens },
        {
          params: {
            endpoint: "/Payment/Verify-MoMo-OTP",
            target: LAMBDA_TARGET,
          },
        }
      );
      return response.data;
    } catch (error) {
      return rejectWithValue({
        message: toErrorPayload(error, "Invalid or expired verification code"),
        attemptsRemaining: error.response?.data?.attemptsRemaining,
        expired: Boolean(error.response?.data?.expired),
        status: error.response?.status || 0,
      });
    }
  }
);

// 1️⃣ Generate Payment Code (Lambda generates 6-digit random code)
// NOTE: no PSP is sent from the browser — the Lambda uses its own
// server-side PSP (process.env.PSP) if/when it calls Transflow.
export const generatePaymentCode = createAsyncThunk(
  "payment/generatePaymentCode",
  async ({ refNo, msisdn, amount, network, narration }, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.post(
        "",
        { refNo, msisdn, amount, network, narration },
        {
          params: {
            endpoint: "/Payment/Generate-Verification-Code",
            target: LAMBDA_TARGET,
          },
        }
      );
      return response.data;
    } catch (error) {
      return rejectWithValue(
        toErrorPayload(error, "Failed to generate payment verification code")
      );
    }
  }
);

// 2️⃣ Verify Payment Code & Initiate Transflow Payment
export const verifyPaymentCodeAndInitiateDebit = createAsyncThunk(
  "payment/verifyPaymentCodeAndInitiateDebit",
  async (
    { refNo, code, msisdn, amount, network, narration },
    { rejectWithValue }
  ) => {
    try {
      const response = await axiosInstance.post(
        "",
        { refNo, code, msisdn, amount, network, narration },
        {
          params: {
            endpoint: "/Payment/Verify-Payment-Code",
            target: LAMBDA_TARGET,
          },
        }
      );
      return response.data;
    } catch (error) {
      return rejectWithValue(
        toErrorPayload(error, CUSTOMER_SERVICE_ASSISTANCE_MSG)
      );
    }
  }
);

// 3️⃣ Verify Transaction Result (Lambda queries Transflow & verifies confirmation)
export const verifyTransactionResult = createAsyncThunk(
  "payment/verifyTransactionResult",
  async ({ refNo }, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.post(
        "",
        { refNo },
        {
          params: {
            endpoint: "/Payment/Verify-Transaction-Status",
            target: LAMBDA_TARGET,
          },
        }
      );
      return response.data;
    } catch (error) {
      return rejectWithValue(
        toErrorPayload(error, "Failed to verify transaction status")
      );
    }
  }
);

// 4️⃣ Debit Customer (Original proxy thunk preserved for full compatibility)
export const debitCustomer = createAsyncThunk(
  "payment/debitCustomer",
  async ({ refNo, msisdn, amount, network, narration }, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.post(
        "",
        { refNo, msisdn, amount, network, narration },
        {
          params: {
            endpoint: "/PaymentPrompt/DebitCustomer",
            target: LAMBDA_TARGET,
          },
        }
      );

      // Return raw gateway response: { responseCode, responseMessage, ... }
      return response.data;
    } catch (error) {
      return rejectWithValue(
        toErrorPayload(error, CUSTOMER_SERVICE_ASSISTANCE_MSG)
      );
    }
  }
);

// 5️⃣ Validate Account
export const validateAccount = createAsyncThunk(
  "payment/validateAccount",
  async ({ msisdn, network }, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.post(
        "",
        { msisdn, network },
        {
          params: {
            endpoint: "/PaymentPrompt/ValidateAccount",
            target: LAMBDA_TARGET,
          },
        }
      );
      return response.data;
    } catch (error) {
      return rejectWithValue(
        toErrorPayload(error, CUSTOMER_SERVICE_ASSISTANCE_MSG)
      );
    }
  }
);

// 6️⃣ Check Transaction Status (Original proxy thunk preserved)
export const checkTransactionStatus = createAsyncThunk(
  "payment/checkTransactionStatus",
  async ({ refNo }, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.post(
        "",
        { refNo },
        {
          params: {
            endpoint: "/PaymentPrompt/CheckTransactionStatus",
            target: LAMBDA_TARGET,
          },
        }
      );
      return response.data; // raw gateway response
    } catch (error) {
      return rejectWithValue(toErrorPayload(error, "Failed to check transaction status"));
    }
  }
);

// 7️⃣ Debit by Customer Network Provider ID
export const debitByCustomerNetworkProviderId = createAsyncThunk(
  "payment/debitByCustomerNetworkProviderId",
  async (
    { transactionNumber, contactNumber, customerNetworkProviderId, amount },
    { rejectWithValue }
  ) => {
    try {
      const response = await axiosInstance.post(
        "",
        {
          transactionNumber,
          contactNumber,
          customerNetworkProviderId,
          amountPaid: amount,
        },
        {
          params: {
            endpoint: "/PaymentPrompt/DebitbyCustomerNetworkProviderId",
            target: LAMBDA_TARGET,
          },
        }
      );
      return response.data;
    } catch (error) {
      return rejectWithValue(
        toErrorPayload(error, "Failed to debit by customer network provider")
      );
    }
  }
);

// 8️⃣ Get Account Hold Name
export const getAccountHoldName = createAsyncThunk(
  "payment/getAccountHoldName",
  async ({ msisdn, network }, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.post(
        "",
        { msisdn, network },
        {
          params: {
            endpoint: "/PaymentPrompt/AccountHoldName",
            target: LAMBDA_TARGET,
          },
        }
      );
      return response.data;
    } catch (error) {
      return rejectWithValue(toErrorPayload(error, "Failed to get account hold name"));
    }
  }
);

// 9️⃣ Get PSP Transactions By Company
// NOTE: CompanyCode is a server-side secret too — the Lambda injects it
// from its COMPANY_CODE environment variable. It must not be sent here.
export const getPSPTransactionsByCompany = createAsyncThunk(
  "payment/getPSPTransactionsByCompany",
  async ({ from, to }, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.get("", {
        params: {
          endpoint: "/PSP/GetPSPTransactionsByCompany",
          target: LAMBDA_TARGET,
          from,
          to,
        },
      });
      return response.data;
    } catch (error) {
      return rejectWithValue(
        toErrorPayload(error, "Failed to fetch PSP transactions report")
      );
    }
  }
);

// ==================== SLICE ====================
const initialState = {
  debitCustomerData: null,
  validateAccountData: null,
  transactionStatus: null,
  debitNetworkData: null,
  accountHoldName: null,
  pspTransactionsReport: null,
  verificationCodeData: null,
  verifiedPaymentData: null,
  verifiedTransactionStatus: null,
  otpData: null,

  loading: false,
  validating: false,
  checkingStatus: false,
  generatingCode: false,
  verifyingCode: false,
  sendingOtp: false,
  verifyingOtp: false,
  otpError: null,
  error: null,
};

const paymentSlice = createSlice({
  name: "payment",
  initialState,
  reducers: {
    resetPaymentState: (state) => {
      state.debitCustomerData = null;
      state.validateAccountData = null;
      state.transactionStatus = null;
      state.debitNetworkData = null;
      state.accountHoldName = null;
      state.pspTransactionsReport = null;
      state.verificationCodeData = null;
      state.verifiedPaymentData = null;
      state.verifiedTransactionStatus = null;
      state.otpData = null;

      state.loading = false;
      state.validating = false;
      state.checkingStatus = false;
      state.generatingCode = false;
      state.verifyingCode = false;
      state.sendingOtp = false;
      state.verifyingOtp = false;
      state.otpError = null;
      state.error = null;
    },
    resetOtpState: (state) => {
      state.otpData = null;
      state.sendingOtp = false;
      state.verifyingOtp = false;
      state.otpError = null;
    },
    resetPSPTransactionsReport: (state) => {
      state.pspTransactionsReport = null;
      state.error = null;
    },
    resetValidateAccountData: (state) => {
      state.validateAccountData = null;
      state.validating = false;
    },
    resetTransactionStatus: (state) => {
      state.transactionStatus = null;
      state.checkingStatus = false;
    },
    resetVerificationCodeData: (state) => {
      state.verificationCodeData = null;
      state.generatingCode = false;
      state.verifyingCode = false;
    },
  },
  extraReducers: (builder) => {
    builder
      // Send MoMo SMS OTP
      .addCase(sendMoMoOtp.pending, (state) => {
        state.sendingOtp = true;
        state.otpError = null;
      })
      .addCase(sendMoMoOtp.fulfilled, (state, action) => {
        state.sendingOtp = false;
        state.otpData = action.payload;
      })
      .addCase(sendMoMoOtp.rejected, (state, action) => {
        state.sendingOtp = false;
        state.otpError = action.payload?.message || action.payload || action.error?.message;
      })

      // Verify MoMo SMS OTP
      .addCase(verifyMoMoOtp.pending, (state) => {
        state.verifyingOtp = true;
        state.otpError = null;
      })
      .addCase(verifyMoMoOtp.fulfilled, (state, action) => {
        state.verifyingOtp = false;
        state.otpData = action.payload;
      })
      .addCase(verifyMoMoOtp.rejected, (state, action) => {
        state.verifyingOtp = false;
        state.otpError = action.payload?.message || action.payload || action.error?.message;
      })

      // Generate Payment Code
      .addCase(generatePaymentCode.pending, (state) => {
        state.generatingCode = true;
        state.error = null;
      })
      .addCase(generatePaymentCode.fulfilled, (state, action) => {
        state.generatingCode = false;
        state.verificationCodeData = action.payload;
      })
      .addCase(generatePaymentCode.rejected, (state, action) => {
        state.generatingCode = false;
        state.error = action.payload || action.error?.message;
      })

      // Verify Payment Code & Initiate Debit
      .addCase(verifyPaymentCodeAndInitiateDebit.pending, (state) => {
        state.verifyingCode = true;
        state.loading = true;
        state.error = null;
      })
      .addCase(verifyPaymentCodeAndInitiateDebit.fulfilled, (state, action) => {
        state.verifyingCode = false;
        state.loading = false;
        state.verifiedPaymentData = action.payload;
        state.debitCustomerData = action.payload?.data || action.payload;
      })
      .addCase(verifyPaymentCodeAndInitiateDebit.rejected, (state, action) => {
        state.verifyingCode = false;
        state.loading = false;
        state.error = action.payload || action.error?.message || "Payment verification failed";
      })

      // Verify Transaction Result
      .addCase(verifyTransactionResult.pending, (state) => {
        state.checkingStatus = true;
        state.error = null;
      })
      .addCase(verifyTransactionResult.fulfilled, (state, action) => {
        state.checkingStatus = false;
        state.verifiedTransactionStatus = action.payload;
        state.transactionStatus = action.payload?.data || action.payload;
      })
      .addCase(verifyTransactionResult.rejected, (state, action) => {
        state.checkingStatus = false;
        state.error = action.payload || action.error?.message;
      })

      // Debit Customer
      .addCase(debitCustomer.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(debitCustomer.fulfilled, (state, action) => {
        state.loading = false;
        state.debitCustomerData = action.payload;
      })
      .addCase(debitCustomer.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || action.error?.message || CUSTOMER_SERVICE_ASSISTANCE_MSG;
      })

      // Validate Account
      .addCase(validateAccount.pending, (state) => {
        state.validating = true;
        state.error = null;
      })
      .addCase(validateAccount.fulfilled, (state, action) => {
        state.validating = false;
        state.validateAccountData = action.payload;
      })
      .addCase(validateAccount.rejected, (state, action) => {
        state.validating = false;
        state.error = action.payload || action.error?.message || CUSTOMER_SERVICE_ASSISTANCE_MSG;
      })

      // Check Transaction Status
      .addCase(checkTransactionStatus.pending, (state) => {
        state.checkingStatus = true;
        state.error = null;
      })
      .addCase(checkTransactionStatus.fulfilled, (state, action) => {
        state.checkingStatus = false;
        state.transactionStatus = action.payload;
      })
      .addCase(checkTransactionStatus.rejected, (state, action) => {
        state.checkingStatus = false;
        state.error = action.payload || action.error?.message;
      })

      // Debit by Customer Network Provider ID
      .addCase(debitByCustomerNetworkProviderId.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(debitByCustomerNetworkProviderId.fulfilled, (state, action) => {
        state.loading = false;
        state.debitNetworkData = action.payload;
      })
      .addCase(debitByCustomerNetworkProviderId.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || action.error?.message;
      })

      // Account Hold Name
      .addCase(getAccountHoldName.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(getAccountHoldName.fulfilled, (state, action) => {
        state.loading = false;
        state.accountHoldName = action.payload;
      })
      .addCase(getAccountHoldName.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || action.error?.message;
      })

      // Get PSP Transactions By Company
      .addCase(getPSPTransactionsByCompany.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(getPSPTransactionsByCompany.fulfilled, (state, action) => {
        state.loading = false;
        state.pspTransactionsReport = action.payload;
      })
      .addCase(getPSPTransactionsByCompany.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || action.error?.message;
      });
  },
});

export const {
  resetPaymentState,
  resetOtpState,
  resetPSPTransactionsReport,
  resetValidateAccountData,
  resetTransactionStatus,
  resetVerificationCodeData,
} = paymentSlice.actions;

export default paymentSlice.reducer;
