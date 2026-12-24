import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Button,
  Checkbox,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
} from 'antd';
import {
  AimOutlined,
  CheckCircleFilled,
  CheckCircleOutlined,
  DollarOutlined,
  EditOutlined,
  EnvironmentOutlined,
  ExclamationCircleOutlined,
  InfoCircleOutlined,
  LockOutlined,
  PhoneOutlined,
  PushpinOutlined,
  SearchOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { appStorage as localStorage } from '../utils/secureLocalStorageInit';
import {
  buildGpsDeliveryInfo,
  describeGeolocationError,
  formatGeoLocation,
  getCurrentPosition,
  reverseGeocodeLocation,
} from '../utils/deliveryLocation.mjs';
import {
  applyRegionalDeliveryRules,
  getRegionRule,
} from '../utils/regionDelivery.mjs';

const { TextArea } = Input;
const { Option } = Select;

const checkoutFormStyles = `
.cf-form-ui {
  width: 100%;
}
.cf-form-ui .ant-form-item {
  margin-bottom: 18px;
}
.cf-form-ui .ant-form-item-label > label {
  color: #1f3327;
  font-size: 13px;
  font-weight: 700;
}
.cf-form-ui .ant-input-affix-wrapper,
.cf-form-ui .ant-input,
.cf-form-ui .ant-input-number,
.cf-form-ui .ant-select-selector {
  border-color: #D5E9E0 !important;
  border-radius: 4px !important;
}
.cf-form-ui .ant-input-affix-wrapper,
.cf-form-ui .ant-input,
.cf-form-ui .ant-input-number {
  min-height: 46px;
}
.cf-form-ui .ant-input-affix-wrapper-focused,
.cf-form-ui .ant-input:focus,
.cf-form-ui .ant-select-focused .ant-select-selector {
  border-color: #00A057 !important;
  box-shadow: 0 0 0 3px rgba(34, 197, 94, .14) !important;
}
.cf-form-ui .cf-locked-field {
  background: #F3FBF7;
}
.cf-form-ui .cf-locked-field input {
  color: #264d36;
  font-weight: 700;
}
.cf-field-note {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  margin-top: 8px;
  color: #64756b;
  font-size: 12px;
  line-height: 1.5;
}
.cf-lock-note {
  color: #00874B;
}
.cf-address-card {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 14px;
  padding: 15px 16px;
  border: 1px solid #CFEFE0;
  border-radius: 4px;
  background: linear-gradient(135deg, #ffffff 0%, #F3FBF7 100%);
  color: #1f2937;
  cursor: pointer;
  text-align: left;
  transition: transform .18s ease, box-shadow .18s ease, border-color .18s ease;
}
.cf-address-card:hover {
  transform: translateY(-1px);
  border-color: #26B36B;
  box-shadow: 0 10px 24px rgba(34, 197, 94, .12);
}
.cf-address-card-selected {
  border-color: #5EC98F;
  background: linear-gradient(135deg, #EFFEF7 0%, #ffffff 100%);
}
.cf-address-icon {
  display: grid;
  width: 44px;
  height: 44px;
  flex: 0 0 44px;
  place-items: center;
  border-radius: 4px;
  background: #DAFEEE;
  border: 1px solid #B8FADC;
  color: #00914E;
  font-size: 19px;
}
.cf-address-copy {
  min-width: 0;
  flex: 1;
}
.cf-address-eyebrow {
  display: block;
  margin-bottom: 3px;
  color: #00914E;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: .09em;
  text-transform: uppercase;
}
.cf-address-value {
  display: block;
  color: #14281d;
  font-size: 14px;
  font-weight: 800;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.cf-address-subtitle {
  display: block;
  margin-top: 3px;
  color: #6b7c72;
  font-size: 12px;
  line-height: 1.4;
}
.cf-address-action {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 6px;
  padding: 8px 11px;
  border: 1px solid #B8FADC;
  border-radius: 4px;
  background: #EFFEF7;
  color: #00874B;
  font-size: 12px;
  font-weight: 750;
  transition: background .15s ease;
}
.cf-address-card:hover .cf-address-action {
  background: #DAFEEE;
}
.cf-guest-gate {
  display: flex;
  gap: 12px;
  padding: 15px;
  border: 1px solid #CCF0DF;
  border-radius: 4px;
  background: #EFFEF7;
}
.cf-guest-gate-icon {
  display: grid;
  width: 38px;
  height: 38px;
  flex: 0 0 38px;
  place-items: center;
  border-radius: 4px;
  background: #DAFEEE;
  color: #00874B;
  font-size: 17px;
}
.cf-guest-gate strong {
  display: block;
  margin: 1px 0 4px;
  color: #006738;
  font-size: 13px;
}
.cf-guest-gate p {
  margin: 0;
  color: #4f6b59;
  font-size: 12px;
  line-height: 1.5;
}
.cf-gps-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  min-height: 44px;
  margin-top: 10px;
  padding: 10px 14px;
  border: 1px solid #00914E;
  border-radius: 4px;
  background: #ffffff;
  color: #00874B;
  font-size: 13px;
  font-weight: 750;
  cursor: pointer;
  transition: background .15s ease, border-color .15s ease, opacity .15s ease;
}
.cf-gps-btn:hover:not(:disabled) {
  border-color: #26B36B;
  background: #EFFEF7;
}
.cf-gps-btn:disabled {
  opacity: .65;
  cursor: wait;
}
.cf-gps-btn-modal {
  margin: 0 0 14px;
}
.cf-gps-feedback {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  margin-top: 10px;
  padding: 10px 12px;
  border-radius: 4px;
  font-size: 12px;
  line-height: 1.5;
}
.cf-gps-feedback .anticon {
  margin-top: 2px;
  flex: 0 0 auto;
}
.cf-gps-feedback-success {
  background: #EFFEF7;
  border: 1px solid #B8FADC;
  color: #007A41;
}
.cf-gps-feedback-success .anticon {
  color: #00914E;
}
.cf-gps-feedback-error {
  background: #FEF2F3;
  border: 1px solid #FFC9CF;
  color: #A51A28;
}
.cf-gps-feedback-error .anticon {
  color: #BF1E30;
}
.cf-saved-delivery {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  margin-bottom: 12px;
  padding: 10px 12px;
  border: 1px solid #B8FADC;
  border-radius: 4px;
  background: #EFFEF7;
  font-size: 12px;
  line-height: 1.5;
  color: #007A41;
}
.cf-saved-delivery-copy {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1 1 200px;
}
.cf-saved-delivery-copy strong {
  color: #006738;
  font-size: 12.5px;
}
.cf-saved-delivery-copy span {
  color: #2c3330;
  overflow-wrap: anywhere;
}
.cf-saved-delivery-actions {
  display: flex;
  gap: 6px;
  align-items: center;
}
.cf-save-details-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  font-size: 12.5px;
  color: #2c3330;
  cursor: pointer;
}
.cf-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}
.cf-agent-fee-row {
  display: flex;
  align-items: center;
  gap: 10px;
}
.cf-agent-fee-row .ant-input-number {
  width: 170px;
}

/* ── Minimal Light-Green Delivery Modal ── */
.cf-location-modal .ant-modal-content {
  overflow: hidden;
  border-radius: 22px;
  border: 1px solid #DAFEEE;
  box-shadow: 0 24px 60px rgba(15, 45, 25, .14);
}
.cf-location-modal .ant-modal-close {
  top: 18px;
  right: 18px;
  width: 32px;
  height: 32px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid #DAFEEE;
  color: #4b6354;
  transition: background .15s ease, color .15s ease;
}
.cf-location-modal .ant-modal-close:hover {
  background: #DAFEEE;
  color: #006738;
}

.cf-location-hero {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 20px 56px 18px 22px;
  background: linear-gradient(135deg, #F4FDF9 0%, #E5FAF0 100%);
  border-bottom: 1px solid #DAFEEE;
}
.cf-location-hero-icon {
  display: grid;
  width: 44px;
  height: 44px;
  flex: 0 0 44px;
  place-items: center;
  border-radius: 4px;
  background: #DAFEEE;
  border: 1px solid #B8FADC;
  color: #00914E;
  font-size: 20px;
}
.cf-location-hero h3 {
  margin: 0;
  color: #112a1b;
  font-size: 17px;
  font-weight: 800;
  letter-spacing: -.01em;
}
.cf-location-hero p {
  margin: 2px 0 0;
  color: #5c7666;
  font-size: 12.5px;
  line-height: 1.4;
}

.cf-location-content {
  padding: 18px 22px 20px;
  background: #ffffff;
}

/* Mode switcher */
.cf-mode-switch {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 4px;
  margin-bottom: 18px;
  border-radius: 4px;
  background: #F1FBF6;
  border: 1px solid #DAFEEE;
}
.cf-mode-tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 36px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: #5c7666;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  transition: color .18s ease, background-color .18s ease, border-color .18s ease, box-shadow .18s ease, opacity .18s ease, transform .18s ease;
}
.cf-mode-tab:hover:not(.is-active) {
  color: #007A41;
}
.cf-mode-tab.is-active {
  background: #ffffff;
  color: #00874B;
  box-shadow: 0 2px 8px rgba(22, 163, 74, .10);
  border: 1px solid #B8FADC;
}

.cf-location-step-label {
  display: block;
  margin-bottom: 7px;
  color: #364e3f;
  font-size: 12px;
  font-weight: 750;
}

.cf-location-search {
  margin-bottom: 14px;
}
.cf-location-search .ant-input-affix-wrapper {
  min-height: 44px;
  border-radius: 4px !important;
  border-color: #D4EEE2 !important;
  background: #FAFDFC;
}
.cf-location-search .ant-input-affix-wrapper-focused,
.cf-location-search .ant-input-affix-wrapper:hover {
  border-color: #26B36B !important;
  background: #ffffff;
}
.cf-location-search .ant-input-affix-wrapper-focused {
  box-shadow: 0 0 0 3px rgba(34, 197, 94, .14) !important;
}
.cf-location-search .ant-input {
  background: transparent;
}

.cf-location-results {
  display: grid;
  max-height: 220px;
  gap: 6px;
  margin: 0 0 14px;
  padding-right: 2px;
  overflow-y: auto;
}
.cf-location-results::-webkit-scrollbar {
  width: 5px;
}
.cf-location-results::-webkit-scrollbar-thumb {
  background: #C9EFDE;
  border-radius: 99px;
}
.cf-location-result {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 13px;
  border: 1px solid #E6F4EE;
  border-radius: 4px;
  background: #ffffff;
  cursor: pointer;
  text-align: left;
  transition: background .15s ease, border-color .15s ease, transform .12s ease;
}
.cf-location-result:hover {
  border-color: #5EC98F;
  background: #EFFEF7;
}
.cf-location-result-name {
  display: block;
  color: #162c1e;
  font-size: 13px;
  font-weight: 750;
}
.cf-location-result-region {
  display: block;
  margin-top: 1px;
  color: #72887a;
  font-size: 11px;
}
.cf-location-result-fee {
  flex: 0 0 auto;
  padding: 4px 9px;
  border-radius: 999px;
  background: #DAFEEE;
  color: #00874B;
  font-size: 11px;
  font-weight: 800;
}

.cf-location-selects {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.cf-location-selects .ant-select {
  width: 100%;
}
.cf-location-selects .ant-select-selector {
  min-height: 44px !important;
  align-items: center;
  border-radius: 4px !important;
  border-color: #D4EEE2 !important;
  background: #FAFDFC !important;
}
.cf-location-selects .ant-select-focused .ant-select-selector,
.cf-location-selects .ant-select:hover .ant-select-selector {
  border-color: #26B36B !important;
  background: #ffffff !important;
}
.cf-location-selects .ant-select-focused .ant-select-selector {
  box-shadow: 0 0 0 3px rgba(34, 197, 94, .14) !important;
}
.cf-town-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.cf-town-option-fee {
  color: #00914E;
  font-size: 11px;
  font-weight: 750;
}

.cf-selected-location {
  display: flex;
  align-items: center;
  gap: 11px;
  margin-top: 14px;
  padding: 12px 14px;
  border: 1px solid #B8FADC;
  border-radius: 4px;
  background: #EFFEF7;
}
.cf-selected-location-icon {
  color: #00914E;
  font-size: 18px;
}
.cf-selected-location-copy {
  min-width: 0;
  flex: 1;
}
.cf-selected-location-copy span {
  display: block;
  color: #4d7c5c;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: .08em;
  text-transform: uppercase;
}
.cf-selected-location-copy strong {
  display: block;
  margin-top: 2px;
  color: #006738;
  font-size: 13.5px;
}
.cf-fee-pill {
  padding: 4px 10px;
  border-radius: 999px;
  background: #DAFEEE;
  border: 1px solid #B8FADC;
  color: #00874B;
  font-size: 11.5px;
  font-weight: 800;
  white-space: nowrap;
}

.cf-manual-textarea.ant-input-textarea-affix-wrapper,
.cf-manual-textarea .ant-input {
  border-radius: 4px !important;
  border-color: #D4EEE2 !important;
  background: #FAFDFC;
}
.cf-manual-textarea .ant-input:focus {
  border-color: #26B36B !important;
  background: #ffffff;
  box-shadow: 0 0 0 3px rgba(34, 197, 94, .14) !important;
}

.cf-save-row {
  display: flex;
  align-items: center;
  margin-top: 14px;
  padding: 10px 12px;
  border-radius: 4px;
  background: #F5FCF9;
  border: 1px solid #E0F4EB;
}
.cf-save-row .ant-checkbox-checked .ant-checkbox-inner {
  background-color: #00A057;
  border-color: #00A057;
}
.cf-save-row .ant-checkbox-wrapper {
  color: #274432;
  font-size: 12.5px;
  font-weight: 600;
}

.cf-location-hint {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  margin-top: 10px;
  color: #6b7f72;
  font-size: 11.5px;
  line-height: 1.45;
}
.cf-location-hint .anticon {
  margin-top: 2px;
  color: #00A057;
}

.cf-location-empty {
  padding: 18px 14px;
  border: 1px dashed #C9EFDE;
  border-radius: 4px;
  background: #F8FDFB;
  color: #5b7263;
  font-size: 12.5px;
  text-align: center;
}
.cf-location-empty button {
  margin-top: 6px;
  padding: 0;
  border: 0;
  background: none;
  color: #00914E;
  font-size: 12.5px;
  font-weight: 750;
  cursor: pointer;
  text-decoration: underline;
}

.cf-location-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid #E9F5F0;
}
.cf-location-footer .ant-btn {
  min-height: 42px;
  padding: 0 18px;
  border-radius: 4px;
  font-size: 13px;
  font-weight: 750;
}
.cf-location-footer .cf-cancel-btn {
  border-color: #D4EEE2;
  color: #466150;
}
.cf-location-footer .cf-cancel-btn:hover {
  border-color: #5EC98F !important;
  color: #00874B !important;
  background: #EFFEF7 !important;
}
.cf-location-footer .cf-save-location {
  border: 0;
  background: #00A057;
  color: #ffffff;
  box-shadow: 0 6px 16px rgba(34, 197, 94, .24);
}
.cf-location-footer .cf-save-location:hover:not(:disabled) {
  background: #00914E !important;
}
.cf-location-footer .cf-save-location:disabled {
  background: #DAFEEE;
  color: #80B99F;
  box-shadow: none;
}

@media (max-width: 600px) {
  .cf-address-card {
    align-items: flex-start;
    padding: 13px;
  }
  .cf-address-icon {
    width: 40px;
    height: 40px;
    flex-basis: 40px;
    border-radius: 4px;
  }
  .cf-address-action {
    padding: 7px;
    font-size: 0;
  }
  .cf-address-action .anticon {
    font-size: 14px;
  }
  .cf-location-selects {
    grid-template-columns: 1fr;
  }
  .cf-location-content {
    padding: 16px;
  }
  .cf-location-hero {
    padding: 16px 48px 15px 16px;
  }
  .cf-location-hero h3 {
    font-size: 15.5px;
  }
  .cf-location-footer {
    display: grid;
    grid-template-columns: 1fr 1.4fr;
  }
}
`;

const isFreeFee = value => {
  // FREE delivery ONLY when the fee explicitly says so — i.e. the string
  // "Free delivery" in Locations.js (e.g. Greater Accra towns). A numeric
  // 0 fee or 'N/A' does NOT mean free: it means the fee is still to be
  // confirmed, and must display "Delivery fee to be confirmed".
  return String(value ?? '').trim().toLowerCase().includes('free');
};

const numericFee = value => {
  if (isFreeFee(value)) return 0;
  if (typeof value === 'number') return value;

  const parsed = Number(String(value ?? '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
};

const locationFeeLabel = value => {
  if (isFreeFee(value)) return 'Free delivery';

  const amount = numericFee(value);
  return amount > 0
    ? `GH₵ ${amount.toFixed(2)}`
    : 'Delivery fee to be confirmed';
};

/* ── Free-delivery lookup from the Locations data ──────────────────
   A listed town is FREE only when its delivery_fee explicitly says so
   (the string "Free delivery", e.g. Greater Accra towns). Towns with a
   numeric 0 fee (many Ashanti/Eastern/Bono/Central/Volta towns) or an
   'N/A' fee (manual addresses) are NOT free — they display "Delivery
   fee to be confirmed". Looking the town up also recognises explicitly
   free towns saved by older code without the isFreeDelivery flag. */
const parseTownRegion = (address = '') => {
  const match = String(address).match(/^(.*)\s*\(([^)]+)\)\s*$/);
  return match ? { town: match[1].trim(), region: match[2].trim() } : null;
};

const findListedTownFee = (deliveryInfo, locationList) => {
  // Manual addresses have an unknown fee — never classify them by lookup.
  if (!deliveryInfo?.address || deliveryInfo?.isManual) return undefined;
  const parsed = parseTownRegion(deliveryInfo.address);
  if (!parsed) return undefined;
  const regionData = (Array.isArray(locationList) ? locationList : []).find(
    r => String(r.region || '').trim().toLowerCase() === parsed.region.toLowerCase()
  );
  const townData = regionData?.towns?.find(
    t => String(t.name || '').trim().toLowerCase() === parsed.town.toLowerCase()
  );
  return townData?.delivery_fee;
};

const readStoredObject = value => {
  if (typeof value !== 'string') return value;

  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

const CheckoutForm = ({
  customerName,
  setCustomerName,
  customerNumber,
  setCustomerNumber,
  phoneLocked = false,
  deliveryInfo,
  setDeliveryInfo,
  orderNote,
  setOrderNote,
  locations,
  customerAccountType,
  isAuthenticated = true,
  customerAccountId,
  // "Save my delivery details" (regular customers only — the agent
  // branch of this form never receives or renders any of this).
  saveDeliveryDetails = false,
  onSaveDeliveryDetailsChange,
  savedDelivery = null,
  onUseSavedDelivery,
  onRemoveSavedDelivery,
}) => {
  const isAgent =
    String(customerAccountType || '').toLowerCase() === 'agent';

  const [region, setRegion] = useState('');
  const [town, setTown] = useState('');
  const [fee, setFee] = useState(null);
  const [manualAddress, setManualAddress] = useState('');
  const [manualMode, setManualMode] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [saveAddress, setSaveAddress] = useState(false);

  // GPS detection (customer checkout only — agents order for a walk-in
  // customer, so the agent device's own location is not their address).
  // gpsStatus: idle | locating | geocoding | success | error.
  // gpsSource remembers which surface ('field' button below the address
  // card, or 'modal' button inside the picker) the feedback belongs to.
  const [gpsStatus, setGpsStatus] = useState('idle');
  const [gpsError, setGpsError] = useState('');
  const [gpsSource, setGpsSource] = useState(null);
  // Detection captured inside the picker modal, carried into handleSave
  // while the customer reviews/edits the manual address text.
  const [pendingGps, setPendingGps] = useState(null);
  // Region confirmed for a manual/GPS address in the picker ('' = none).
  // Prefilled from GPS detection, but always editable: if the customer
  // edits the address text, the detected region is offered for
  // confirmation rather than silently assumed, and delivery fee /
  // payment options recalculate from the confirmed region on save
  // (see utils/regionDelivery.mjs).
  const [manualRegion, setManualRegion] = useState('');
  const [savedOfferDismissed, setSavedOfferDismissed] = useState(false);
  useEffect(() => { setSavedOfferDismissed(false); }, [savedDelivery]);
  const gpsBusy = gpsStatus === 'locating' || gpsStatus === 'geocoding';
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const [agentManualAddress, setAgentManualAddress] = useState(
    () => deliveryInfo?.address || ''
  );
  const [agentDeliveryFee, setAgentDeliveryFee] = useState(
    () => Number(deliveryInfo?.fee) || 0
  );

  const locationList = useMemo(
    () => (Array.isArray(locations) ? locations : []),
    [locations]
  );

  const searchResults = useMemo(() => {
    const query = searchText.trim().toLowerCase();
    if (!query) return [];

    return locationList.flatMap(location =>
      (location.towns || [])
        .filter(
          townData =>
            String(townData.name || '').toLowerCase().includes(query) ||
            String(location.region || '').toLowerCase().includes(query)
        )
        .map(townData => ({
          region: location.region,
          town: townData,
        }))
    );
  }, [locationList, searchText]);

  const selectedRegion = locationList.find(
    location => location.region === region
  );

  const selectedTowns = selectedRegion?.towns || [];

  // Restore only a delivery address saved for this signed-in account.
  // Old or unowned guest addresses are deliberately ignored.
  useEffect(() => {
    if (!isAuthenticated || isAgent || customerAccountId == null) return;

    try {
      const saved = readStoredObject(localStorage.getItem('deliveryInfo'));

      const owner =
        saved?.customerId ?? saved?.Customerid ?? saved?.CustomerId;

      if (
        !saved?.address ||
        owner == null ||
        String(owner) !== String(customerAccountId)
      ) {
        return;
      }

      setDeliveryInfo(previous => {
        if (
          previous?.address === saved.address &&
          Number(previous?.fee) === Number(saved.fee)
        ) {
          return previous;
        }

        // Never let a previously saved address replace a delivery the
        // customer has already chosen in this session — in particular a
        // GPS-detected address (or any address with a confirmed region).
        // This restore also runs when sign-in completes mid-checkout,
        // potentially minutes after GPS detection; clobbering the GPS
        // result here is what made the detected region (and with it the
        // Greater Accra Cash on Delivery option) disappear.
        if (previous?.source === 'gps' || previous?.region) {
          return previous;
        }

        return { ...previous, ...saved };
      });
    } catch {
      // Address restoration is best effort.
    }
  }, [isAuthenticated, isAgent, customerAccountId, setDeliveryInfo]);

  // Keep the agent address and fee reflected in the checkout state.
  useEffect(() => {
    if (!isAuthenticated || !isAgent) return;

    const amount = Math.max(0, Number(agentDeliveryFee) || 0);
    const nextInfo = {
      address: agentManualAddress.trim(),
      fee: amount,
      feeDisplay: amount > 0 ? `₵${amount}` : 'N/A',
      isManual: true,
      isFreeDelivery: false,
      customerId: customerAccountId,
    };

    setDeliveryInfo(previous => {
      if (
        previous?.address === nextInfo.address &&
        Number(previous?.fee || 0) === nextInfo.fee &&
        previous?.feeDisplay === nextInfo.feeDisplay
      ) {
        return previous;
      }

      return nextInfo;
    });
  }, [
    isAuthenticated,
    isAgent,
    agentManualAddress,
    agentDeliveryFee,
    customerAccountId,
    setDeliveryInfo,
  ]);

  // Self-heal addresses saved before free towns were flagged: if the
  // saved location is a listed free-delivery town, upgrade it in place
  // to fee 0 / 'Free delivery' / isFreeDelivery so this form shows
  // "Free delivery" (not "Delivery fee to be confirmed") and the
  // checkout page offers Cash on Delivery — with no need to re-pick.
  useEffect(() => {
    if (!isAuthenticated || isAgent) return;
    if (!deliveryInfo?.address || deliveryInfo?.isManual) return;
    if (!isFreeFee(findListedTownFee(deliveryInfo, locationList))) return;
    if (
      deliveryInfo.isFreeDelivery === true &&
      deliveryInfo.feeDisplay === 'Free delivery' &&
      Number(deliveryInfo.fee) === 0
    ) {
      return;
    }
    setDeliveryInfo(previous => {
      if (!previous?.address || previous.isManual) return previous;
      if (!isFreeFee(findListedTownFee(previous, locationList))) return previous;
      return {
        ...previous,
        fee: 0,
        feeDisplay: 'Free delivery',
        isFreeDelivery: true,
        isManual: false,
      };
    });
  }, [isAuthenticated, isAgent, deliveryInfo, locationList, setDeliveryInfo]);

  // Detect the device location (browser Geolocation API asks for the
  // customer's permission), reverse-geocode it with BigDataCloud's free
  // client-side API (no API key — called from the browser with the
  // customer's own GPS coordinates), then populate the delivery address.
  //  - target 'field': fills the delivery address directly (one-tap path).
  //  - target 'modal': fills the picker's manual-entry field so the
  //    customer can review/edit before tapping "Use this location".
  // Manual entry and the town picker remain available in every state.
  const detectCurrentLocation = async (target = 'field') => {
    // GPS detection is for regular customers only. Agents manually write
    // the walk-in customer's delivery address (see the agent branch
    // above) — the detecting device's own location is never their
    // customer's address, so agents can never trigger detection.
    if (isAgent) return;
    if (gpsBusy) return;

    setGpsSource(target);
    setGpsError('');
    setGpsStatus('locating');

    try {
      const coords = await getCurrentPosition({
        geolocation:
          typeof navigator !== 'undefined' ? navigator.geolocation : undefined,
        isSecureContext:
          typeof window !== 'undefined' ? window.isSecureContext : false,
      });
      if (!mountedRef.current) return;

      setGpsStatus('geocoding');
      const detected = await reverseGeocodeLocation({
        latitude: coords.latitude,
        longitude: coords.longitude,
      });
      if (!mountedRef.current) return;

      const info = buildGpsDeliveryInfo({
        ...detected,
        customerId: customerAccountId,
      });

      if (target === 'modal') {
        setManualMode(true);
        setManualAddress(info.address);
        setPendingGps(info);
        setManualRegion(info.region || '');
      } else {
        setPendingGps(null);
        // Apply centralized region rules (e.g. Greater Accra / Ashanti
        // free delivery) to the detected address right away.
        const applied = applyRegionalDeliveryRules(info);
        setDeliveryInfo(applied);
        // Persist the detected delivery (signed-in customers only, same
        // 'deliveryInfo' record the picker save/restore uses) so the
        // detected region and its regional free-delivery / Cash on
        // Delivery treatment survive a page reload or remount minutes
        // later, instead of reverting to the account's bare address
        // string. Best effort — storage failure changes nothing.
        try {
          if (isAuthenticated && customerAccountId != null) {
            localStorage.setItem('deliveryInfo', applied);
          }
        } catch {
          // Storage is best effort.
        }
      }
      setGpsStatus('success');
    } catch (error) {
      if (!mountedRef.current) return;
      setGpsStatus('error');
      setGpsError(
        error?.isDeliveryLocationError
          ? error.message
          : describeGeolocationError(error).message
      );
    }
  };

  const gpsButtonLabel = target => {
    if (gpsBusy && gpsSource === target) {
      return gpsStatus === 'locating'
        ? 'Detecting location…'
        : 'Finding your address…';
    }
    return 'Use My Current Location';
  };

  const openLocationPicker = () => {
    if (!isAuthenticated) return;

    // Reopening a GPS-filled address lands on the manual tab with the
    // detected text (and coordinates) intact, ready to edit. Town and
    // plain-manual addresses keep the existing picker behaviour.
    const existingGps =
      deliveryInfo?.source === 'gps' && deliveryInfo?.address
        ? deliveryInfo
        : null;

    if (existingGps) {
      setManualMode(true);
      setManualAddress(existingGps.address);
      setPendingGps(existingGps);
      setManualRegion(
        existingGps.region || existingGps.locationComponents?.region || ''
      );
    } else {
      setManualMode(false);
      setManualAddress('');
      setPendingGps(null);
      setManualRegion('');
    }
    setSearchText('');
    setRegion('');
    setTown('');
    setFee(null);
    setModalVisible(true);
  };

  const resetModal = () => {
    setModalVisible(false);
    setManualMode(false);
    setManualAddress('');
    setSearchText('');
    setRegion('');
    setTown('');
    setFee(null);
    setPendingGps(null);
    setManualRegion('');
  };

  const handleRegionChange = value => {
    setRegion(value);
    setTown('');
    setFee(null);
    setSearchText('');
  };

  const handleTownChange = value => {
    const selectedTown = selectedTowns.find(
      townData => townData.name === value
    );

    if (!selectedTown) return;

    setTown(value);
    setFee(selectedTown.delivery_fee ?? 0);
  };

  const handleTownSelect = (townName, regionName) => {
    const selectedLocation = locationList.find(
      location => location.region === regionName
    );
    const selectedTown = selectedLocation?.towns?.find(
      townData => townData.name === townName
    );

    if (!selectedTown) return;

    setRegion(regionName);
    setTown(townName);
    setFee(selectedTown.delivery_fee ?? 0);
    setSearchText('');
  };

  const handleSave = () => {
    let address = '';
    let finalFee = 0;
    let feeDisplay = '';
    let isManual = false;

    if (manualMode) {
      address = manualAddress.trim();
      if (!address) return;

      // Regional rules (utils/regionDelivery.mjs): a confirmed Greater
      // Accra / Ashanti region makes this manual/GPS address FREE
      // delivery; any other (or no) region keeps the existing
      // "Delivery fee to be confirmed" behaviour.
      feeDisplay = getRegionRule(manualRegion)?.freeDelivery
        ? 'Free delivery'
        : 'N/A';
      isManual = true;
    } else {
      if (!region || !town || fee === null) return;

      address = `${town} (${region})`;
      finalFee = numericFee(fee);
      // Explicit "Free delivery" towns are free. A numeric 0 fee town is
      // NOT free yet — save it as 'N/A' (same as a manual address) so it
      // displays "Delivery fee to be confirmed".
      feeDisplay = isFreeFee(fee)
        ? 'Free delivery'
        : finalFee === 0
        ? 'N/A'
        : `₵${finalFee}`;
    }

    // When the manual text came from GPS detection in this modal session,
    // retain the detected coordinates/region alongside the (possibly
    // customer-edited) address. Town picks and plain manual entries keep
    // the exact original info shape — no coordinates are invented for them.
    const geoFields =
      manualMode && pendingGps && address
        ? {
            source: 'gps',
            latitude: pendingGps.latitude ?? null,
            longitude: pendingGps.longitude ?? null,
            // The customer-confirmed region wins over the detected one:
            // after editing the address text they may have corrected it.
            region: manualRegion || '',
            geoLocation:
              pendingGps.geoLocation ||
              formatGeoLocation(pendingGps.latitude, pendingGps.longitude),
            locationComponents: pendingGps.locationComponents || {},
          }
        : {};

    // A plain manual entry (no GPS) that picked a region also carries
    // it on the delivery info so checkout can apply the regional
    // free-delivery / payment rules and show the region in the summary.
    const regionField =
      manualMode && manualRegion ? { region: manualRegion } : {};

    const info = {
      address,
      fee: finalFee,
      feeDisplay,
      isManual,
      isFreeDelivery: feeDisplay === 'Free delivery',
      customerId: customerAccountId,
      ...geoFields,
      ...regionField,
    };

    setDeliveryInfo(info);

    // A non-GPS save supersedes any earlier one-tap detection note.
    if (!geoFields.geoLocation && gpsStatus === 'success') {
      setGpsStatus('idle');
      setGpsError('');
      setGpsSource(null);
    }

    try {
      if (saveAddress && isAuthenticated && customerAccountId != null) {
        localStorage.setItem('deliveryInfo', info);
      } else if (!saveAddress) {
        localStorage.removeItem('deliveryInfo');
      }
    } catch {
      // Storage is best effort.
    }

    resetModal();
  };

  const canSave = manualMode
    ? Boolean(manualAddress.trim())
    : Boolean(region && town && fee !== null);

  // Free ONLY if explicitly free: flagged, feeDisplay says "Free
  // delivery", or the saved address is a listed town whose Locations
  // fee is the string "Free delivery". A fee of 0 or 'N/A' is NOT free.
  const savedListedFee = findListedTownFee(deliveryInfo, locationList);
  const savedFeeIsFree =
    deliveryInfo?.isFreeDelivery === true ||
    isFreeFee(deliveryInfo?.feeDisplay) ||
    isFreeFee(savedListedFee);

  // Display rule: explicit free -> "Free delivery"; a positive fee shows
  // the amount; a zero fee or 'N/A' fee -> "Delivery fee to be confirmed".
  const savedFeeLabel = savedFeeIsFree
    ? 'Free delivery'
    : Number(deliveryInfo?.fee) > 0
    ? deliveryInfo?.feeDisplay &&
      String(deliveryInfo.feeDisplay).toLowerCase() !== 'n/a'
      ? `Delivery: ${deliveryInfo.feeDisplay}`
      : `Delivery: GH₵ ${Number(deliveryInfo.fee).toFixed(2)}`
    : 'Delivery fee to be confirmed';

  // Offer the saved delivery details when a record exists and it is not
  // already the current address. Using it only fills the (editable)
  // delivery field — it never submits an order.
  const showSavedOffer = Boolean(savedDelivery?.address) &&
    !savedOfferDismissed &&
    deliveryInfo?.address !== savedDelivery.address;

  return (
    <>
      <style>{checkoutFormStyles}</style>

      <Form layout="vertical" className="cf-form-ui" colon={false}>
        <Form.Item label="Recipient name" required>
          <Input
            prefix={<UserOutlined style={{ color: '#8a9790' }} />}
            value={customerName || ''}
            onChange={event => setCustomerName(event.target.value)}
            placeholder="Enter the recipient's name"
            autoComplete="name"
          />
        </Form.Item>

        <Form.Item label="Recipient contact number" required>
          <Input
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            prefix={<PhoneOutlined style={{ color: '#8a9790' }} />}
            suffix={
              phoneLocked ? (
                <LockOutlined style={{ color: '#00914E' }} />
              ) : null
            }
            className={phoneLocked ? 'cf-locked-field' : ''}
            value={customerNumber || ''}
            readOnly={phoneLocked}
            onChange={event => {
              if (!phoneLocked) {
                setCustomerNumber(event.target.value);
              }
            }}
            placeholder={
              phoneLocked
                ? 'Registered account number unavailable'
                : 'Enter a contact number'
            }
          />

          {phoneLocked && (
            <div className="cf-field-note cf-lock-note">
              <LockOutlined />
              <span>
                This number is fixed to your registered Mobile Money account.
                The recipient name can still be changed.
              </span>
            </div>
          )}
        </Form.Item>

        <Form.Item label="Delivery address" required>
          {!isAuthenticated ? (
            <div className="cf-guest-gate">
              <div className="cf-guest-gate-icon">
                <LockOutlined />
              </div>
              <div>
                <strong>Sign in to choose a delivery location</strong>
                <p>
                  Delivery addresses are not displayed to guests. Once you sign
                  in, choose a region and town or enter an address manually.
                </p>
              </div>
            </div>
          ) : isAgent ? (
            <div>
              <TextArea
                rows={3}
                value={agentManualAddress}
                onChange={event => setAgentManualAddress(event.target.value)}
                placeholder="Enter the delivery address for your customer"
                maxLength={300}
                showCount
              />

              <div className="cf-field-note">
                <PushpinOutlined />
                <span>
                  Add a clear address, landmark or directions for the delivery
                  team.
                </span>
              </div>

              <div style={{ marginTop: 14 }}>
                <div className="cf-location-step-label">Delivery fee</div>
                <div className="cf-agent-fee-row">
                  <InputNumber
                    min={0}
                    step={0.01}
                    precision={2}
                    value={agentDeliveryFee}
                    onChange={value => setAgentDeliveryFee(Number(value) || 0)}
                    prefix={<DollarOutlined />}
                    placeholder="0.00"
                  />
                  <span style={{ color: '#66736b', fontSize: 12 }}>
                    Set to 0 if the fee is not yet known.
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div>
            {showSavedOffer && (
              <div className="cf-saved-delivery" role="status">
                <div className="cf-saved-delivery-copy">
                  <strong>Use your saved delivery details?</strong>
                  <span>
                    {savedDelivery.address}
                    {savedDelivery.region ? ` — ${savedDelivery.region}` : ''}
                  </span>
                </div>
                <div className="cf-saved-delivery-actions">
                  <Button size="small" type="primary" onClick={onUseSavedDelivery}>
                    Use saved details
                  </Button>
                  <Button size="small" danger onClick={onRemoveSavedDelivery}>
                    Remove
                  </Button>
                  <Button
                    size="small"
                    type="text"
                    aria-label="Dismiss saved delivery details"
                    onClick={() => setSavedOfferDismissed(true)}
                  >
                    ✕
                  </Button>
                </div>
              </div>
            )}
            <button
              type="button"
              className={`cf-address-card ${
                deliveryInfo?.address ? 'cf-address-card-selected' : ''
              }`}
              onClick={openLocationPicker}
              aria-label={
                deliveryInfo?.address
                  ? 'Change delivery location'
                  : 'Choose delivery location'
              }
            >
              <span className="cf-address-icon">
                <EnvironmentOutlined />
              </span>

              <span className="cf-address-copy">
                <span className="cf-address-eyebrow">
                  {deliveryInfo?.address
                    ? 'Current delivery location'
                    : 'Delivery location required'}
                </span>

                <span className="cf-address-value">
                  {deliveryInfo?.address || 'Choose your region and town'}
                </span>

                <span className="cf-address-subtitle">
                  {deliveryInfo?.address
                    ? savedFeeLabel
                    : 'Search locations or enter your address manually.'}
                </span>
              </span>

              <span className="cf-address-action">
                {deliveryInfo?.address ? <EditOutlined /> : <AimOutlined />}
                {deliveryInfo?.address ? 'Change' : 'Choose'}
              </span>
            </button>

            <button
              type="button"
              className="cf-gps-btn"
              onClick={() => detectCurrentLocation('field')}
              disabled={gpsBusy && gpsSource === 'field'}
              aria-busy={gpsBusy && gpsSource === 'field'}
            >
              <AimOutlined spin={gpsBusy && gpsSource === 'field'} />
              <span>{gpsButtonLabel('field')}</span>
            </button>
            <span className="cf-sr-only" aria-live="polite">
              {gpsBusy && gpsSource === 'field' ? gpsButtonLabel('field') : ''}
            </span>

            {gpsSource === 'field' && gpsStatus === 'error' && gpsError && (
              <div className="cf-gps-feedback cf-gps-feedback-error" role="alert">
                <ExclamationCircleOutlined />
                <span>{gpsError}</span>
              </div>
            )}

            {gpsSource === 'field' && gpsStatus === 'success' && (
              <div className="cf-gps-feedback cf-gps-feedback-success" role="status">
                <CheckCircleFilled />
                <span>
                  Location detected successfully. Address filled in above —
                  tap the address to edit it if needed.
                  {deliveryInfo?.region && (
                    <>
                      {' '}
                      Detected region: <strong>{deliveryInfo.region}</strong>.
                    </>
                  )}
                </span>
              </div>
            )}

            <label className="cf-save-details-row">
              <Checkbox
                checked={saveDeliveryDetails}
                onChange={event => onSaveDeliveryDetailsChange?.(event.target.checked)}
              />
              <span>Save my delivery details for future purchases</span>
            </label>
            </div>
          )}
        </Form.Item>

        <Form.Item label="Order note (optional)">
          <TextArea
            rows={3}
            value={orderNote || ''}
            onChange={event => setOrderNote(event.target.value)}
            placeholder="Add delivery instructions or other order notes"
            maxLength={500}
            showCount
          />
        </Form.Item>
      </Form>

      <Modal
        className="cf-location-modal"
        open={modalVisible}
        onCancel={resetModal}
        title={null}
        footer={null}
        width={560}
        centered
        destroyOnClose
        styles={{ body: { padding: 0 } }}
      >
        <div className="cf-location-hero">
          <div className="cf-location-hero-icon">
            <EnvironmentOutlined />
          </div>
          <div>
            <h3>Select delivery address</h3>
            <p>Pick your town for instant pricing or type your address manually.</p>
          </div>
        </div>

        <div className="cf-location-content">
          <button
            type="button"
            className="cf-gps-btn cf-gps-btn-modal"
            onClick={() => detectCurrentLocation('modal')}
            disabled={gpsBusy && gpsSource === 'modal'}
            aria-busy={gpsBusy && gpsSource === 'modal'}
          >
            <AimOutlined spin={gpsBusy && gpsSource === 'modal'} />
            <span>{gpsButtonLabel('modal')}</span>
          </button>
          <span className="cf-sr-only" aria-live="polite">
            {gpsBusy && gpsSource === 'modal' ? gpsButtonLabel('modal') : ''}
          </span>

          {gpsSource === 'modal' && gpsStatus === 'error' && gpsError && (
            <div
              className="cf-gps-feedback cf-gps-feedback-error"
              role="alert"
              style={{ marginTop: 0, marginBottom: 14 }}
            >
              <ExclamationCircleOutlined />
              <span>{gpsError}</span>
            </div>
          )}

          {gpsSource === 'modal' && gpsStatus === 'success' && (
            <div
              className="cf-gps-feedback cf-gps-feedback-success"
              role="status"
              style={{ marginTop: 0, marginBottom: 14 }}
            >
              <CheckCircleFilled />
              <span>
                Location detected successfully. Check or edit the address
                below, then tap &ldquo;Use this location&rdquo;.
              </span>
            </div>
          )}

          {/* Minimal 2-mode pill switch */}
          <div className="cf-mode-switch" role="tablist" aria-label="Address entry mode">
            <button
              type="button"
              role="tab"
              aria-selected={!manualMode}
              className={`cf-mode-tab ${!manualMode ? 'is-active' : ''}`}
              onClick={() => {
                setManualMode(false);
                setPendingGps(null);
              }}
            >
              <SearchOutlined />
              <span>Select Town</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={manualMode}
              className={`cf-mode-tab ${manualMode ? 'is-active' : ''}`}
              onClick={() => {
                setManualMode(true);
                setSearchText('');
              }}
            >
              <EditOutlined />
              <span>Enter Manually</span>
            </button>
          </div>

          {!manualMode ? (
            <>
              <div className="cf-location-search">
                <Input
                  size="large"
                  prefix={<SearchOutlined style={{ color: '#00A057' }} />}
                  placeholder="Search town or region (e.g. Madina, Accra)…"
                  value={searchText}
                  onChange={event => setSearchText(event.target.value)}
                  allowClear
                />
              </div>

              {searchText.trim() ? (
                <div className="cf-location-results">
                  {searchResults.length > 0 ? (
                    searchResults.map(({ region: regionName, town: townData }) => (
                      <button
                        type="button"
                        key={`${regionName}-${townData.name}`}
                        className="cf-location-result"
                        onClick={() => handleTownSelect(townData.name, regionName)}
                      >
                        <span>
                          <span className="cf-location-result-name">
                            {townData.name}
                          </span>
                          <span className="cf-location-result-region">
                            {regionName}
                          </span>
                        </span>
                        <span className="cf-location-result-fee">
                          {locationFeeLabel(townData.delivery_fee)}
                        </span>
                      </button>
                    ))
                  ) : (
                    <div className="cf-location-empty">
                      <div>No matching location found for &ldquo;{searchText}&rdquo;.</div>
                      <button
                        type="button"
                        onClick={() => {
                          setManualMode(true);
                          setManualAddress(searchText);
                          setSearchText('');
                        }}
                      >
                        Enter &ldquo;{searchText}&rdquo; manually instead →
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="cf-location-selects">
                  <div>
                    <label className="cf-location-step-label">Region</label>
                    <Select
                      size="large"
                      showSearch
                      value={region || undefined}
                      placeholder="Select region"
                      onChange={handleRegionChange}
                      filterOption={(input, option) =>
                        String(option?.value || '')
                          .toLowerCase()
                          .includes(input.toLowerCase())
                      }
                    >
                      {locationList.map(location => (
                        <Option key={location.region} value={location.region}>
                          {location.region}
                        </Option>
                      ))}
                    </Select>
                  </div>

                  <div>
                    <label className="cf-location-step-label">Town / Area</label>
                    <Select
                      size="large"
                      showSearch
                      value={town || undefined}
                      placeholder={region ? 'Select town' : 'Choose region first'}
                      disabled={!region}
                      onChange={handleTownChange}
                      filterOption={(input, option) =>
                        String(option?.value || '')
                          .toLowerCase()
                          .includes(input.toLowerCase())
                      }
                    >
                      {selectedTowns.map(townData => (
                        <Option
                          key={townData.name}
                          value={townData.name}
                          label={townData.name}
                        >
                          <span className="cf-town-option">
                            <span>{townData.name}</span>
                            <span className="cf-town-option-fee">
                              {locationFeeLabel(townData.delivery_fee)}
                            </span>
                          </span>
                        </Option>
                      ))}
                    </Select>
                  </div>
                </div>
              )}

              {!searchText.trim() && town && fee !== null && (
                <div className="cf-selected-location">
                  <CheckCircleFilled className="cf-selected-location-icon" />
                  <div className="cf-selected-location-copy">
                    <span>Selected location</span>
                    <strong>
                      {town}, {region}
                    </strong>
                  </div>
                  <span className="cf-fee-pill">{locationFeeLabel(fee)}</span>
                </div>
              )}
            </>
          ) : (
            <div>
              <label className="cf-location-step-label">
                Full delivery address &amp; landmark
              </label>
              <TextArea
                className="cf-manual-textarea"
                rows={3}
                value={manualAddress}
                onChange={event => setManualAddress(event.target.value)}
                placeholder="e.g. East Legon, Lagos Avenue, House #14 near Shell Station"
                maxLength={300}
                showCount
                autoFocus
              />

              <div style={{ marginTop: 12 }}>
                <label
                  className="cf-location-step-label"
                  htmlFor="cf-manual-region"
                >
                  Region
                </label>
                <Select
                  id="cf-manual-region"
                  value={manualRegion || undefined}
                  placeholder="Select your region (optional)"
                  onChange={value => setManualRegion(value || '')}
                  style={{ width: '100%' }}
                  allowClear
                >
                  {locationList.map(row => (
                    <Option key={row.region} value={row.region}>
                      {row.region}
                    </Option>
                  ))}
                </Select>

                {pendingGps?.region &&
                  manualRegion === pendingGps.region && (
                    <div
                      className="cf-location-hint"
                      style={{ marginTop: 8, marginBottom: 0 }}
                    >
                      <InfoCircleOutlined />
                      <span>
                        Detected region: <strong>{pendingGps.region}</strong>.
                        If you edited the address, confirm this region is
                        still correct — delivery fees and payment options
                        recalculate from the region selected here.
                      </span>
                    </div>
                  )}

                {getRegionRule(manualRegion)?.freeDelivery && (
                  <div
                    className="cf-location-hint"
                    style={{ marginTop: 8, marginBottom: 0 }}
                  >
                    <CheckCircleFilled />
                    <span>
                      {getRegionRule(manualRegion).cashOnDelivery
                        ? 'Free delivery applies for this region — Cash on Delivery and Mobile Money are available.'
                        : 'Free delivery applies for this region — payment is by Mobile Money.'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="cf-save-row">
            <Checkbox
              checked={saveAddress}
              onChange={e => setSaveAddress(e.target.checked)}
            >
              Save as default delivery address
            </Checkbox>
          </div>

          <div className="cf-location-hint">
            <InfoCircleOutlined />
            <span>
              {manualMode
                ? getRegionRule(manualRegion)?.freeDelivery
                  ? 'Free delivery applies for the selected region.'
                  : 'Our delivery team will confirm the delivery fee for manually entered addresses.'
                : 'Delivery fees are estimated by town. Switch to "Enter Manually" if your location is not listed.'}
            </span>
          </div>

          <div className="cf-location-footer">
            <Button className="cf-cancel-btn" onClick={resetModal}>
              Cancel
            </Button>
            <Button
              type="primary"
              className="cf-save-location"
              icon={<CheckCircleOutlined />}
              disabled={!canSave}
              onClick={handleSave}
            >
              Use this location
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
};

export default CheckoutForm;
