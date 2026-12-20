import { useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import { Radio, Divider, message, Modal } from 'antd';
import {
  validateCart,
  checkOutOrder,
  updateOrderDelivery,
  saveCheckoutDetails,
  saveAddressDetails,
  FRIENDLY_PRICE_UPDATE_MSG,
} from '../Redux/Slice/orderSlice';
import { clearCart, getCartById } from '../Redux/Slice/cartSlice';
import CheckoutForm from '../Component/CheckoutForm';
import AuthModal from '../Component/AuthModal';
import locations from '../Component/Locations';
import {
  ShoppingBagIcon,
  LockClosedIcon,
  UserIcon,
  ExclamationTriangleIcon,
} from '@heroicons/react/24/outline';
import { CheckCircleIcon as CheckCircleSolid } from '@heroicons/react/24/solid';
import {
  generateOrderCode,
  buildOrderDetails,
  assertOrderDetails,
  completedOrderRoute,
  assertOrderAccepted,
  readJSON,

} from '../utils/checkoutFlow.mjs';

const CASH_ON_DELIVERY = 'Cash on Delivery';
const price = item => Number(item?.unitPrice ?? item?.UnitPrice ?? item?.price ?? item?.Price ?? 0);
const qty = item => Number(item?.quantity ?? item?.Quantity ?? item?.qty ?? 1);
const customerId = c => c?.customerAccountNumber ?? c?.CustomerAccountNumber ?? c?.customerId;
const customerNameOf = c => `${c?.firstName || ''} ${c?.lastName || ''}`.trim();
const isGuestValue = value => !value || /^\s*guest\b/i.test(String(value)) || /^\s*n\/?a\s*$/i.test(String(value));

const checkoutStyles = `
:root{--co-green:#006738;--co-green-mid:#007A41;--co-green-600:#00914E;--co-green-light:#DAFEEE;--co-green-lighter:#EFFEF7;--co-dark:#1a1a1a;--co-mid:#555;--co-light:#888;--co-border:#e0e0e0;--co-bg:#f7f7f7;--co-red:#BF1E30;--co-radius:6px;--co-radius-xl:14px}
.co-root,.co-root *{box-sizing:border-box;font-family:'Plus Jakarta Sans',sans-serif;-webkit-font-smoothing:antialiased}.co-root{min-height:100vh;background:#fff;color:var(--co-dark)}
.co-tel{--co-green:#A51A28;--co-green-mid:#8F1624;--co-green-600:#A51A28;--co-green-lighter:#FDF0F1;--co-green-light:#F6E3E5}.co-tel .co-page-header{background:#A51A28;color:white;padding:18px;border-radius:8px}.co-tel .co-page-count{color:#FFEAEC}.co-tel .co-page-header-accent{background:#FFD400}
.co-container{max-width:1780px;margin:0 auto;padding:24px 16px 100px}@media(min-width:1024px){.co-container{padding:32px 40px}}
.co-page-header{display:flex;align-items:center;gap:16px;margin-bottom:24px;padding-bottom:16px;border-bottom:1px solid var(--co-border)}.co-page-header-accent{width:4px;height:28px;border-radius:2px;background:var(--co-green)}.co-page-title{font-size:24px;font-weight:800;letter-spacing:-.02em;margin:0}.co-page-count{font-size:13px;color:var(--co-light);margin:4px 0 0}.co-page-header-line{display:none;flex:1;height:1px;background:var(--co-border)}@media(min-width:768px){.co-page-header-line{display:block}}
.co-layout{display:flex;flex-direction:column;gap:20px}@media(min-width:1024px){.co-layout{flex-direction:row;gap:24px}}.co-sidebar{flex-shrink:0}@media(min-width:1024px){.co-sidebar{width:420px}}.co-main{flex:1;min-width:0}
.co-card{background:#fff;border:1px solid var(--co-border);border-radius:var(--co-radius);overflow:hidden}.co-card-header{padding:16px 20px;border-bottom:1px solid #f0f0f0}.co-card-title{font-size:16px;font-weight:800;margin:0}.co-card-body{padding:16px 20px}.co-section-accent{display:flex;gap:4px;margin-top:8px}.co-section-accent-bar{height:2px;width:32px;background:var(--co-green-600)}.co-section-accent-line{height:2px;flex:1;background:#f0f0f0}
.co-auth-banner,.co-warning-banner{display:flex;gap:12px;padding:12px 14px;border-radius:10px;margin-bottom:16px}.co-auth-banner{background:#EFFEF7;border:1px solid #B8FADC}.co-auth-banner-icon{width:36px;height:36px;border-radius:8px;background:#fff;border:1px solid #B8FADC;display:grid;place-items:center;flex-shrink:0}.co-auth-banner-copy{flex:1}.co-auth-banner-title{font-size:13px;font-weight:800;color:var(--co-green);margin:0 0 3px}.co-auth-banner-desc{font-size:12px;color:#007A41;margin:0;line-height:1.45}.co-auth-banner-btn{margin-top:8px;border:0;background:var(--co-green);color:#fff;border-radius:var(--co-radius);padding:8px 12px;font-size:12px;font-weight:700;cursor:pointer}
.co-toggle-wrap{display:flex;align-items:center;justify-content:space-between;padding:12px 16px;background:var(--co-bg);border:1px solid var(--co-border);border-radius:10px;cursor:pointer;margin-bottom:16px}.co-toggle-left{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;color:var(--co-mid)}.co-toggle-track{width:40px;height:22px;border-radius:11px;padding:2px;transition:background .2s;flex-shrink:0}.co-toggle-track-off{background:#d1d5db}.co-toggle-track-on{background:var(--co-green-600)}.co-toggle-knob{width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 1px 3px #0002;transition:transform .2s}.co-toggle-knob-on{transform:translateX(18px)}.co-warning-banner{background:#fffbeb;border:1px solid #fde68a;align-items:flex-start}.co-warning-banner p{font-size:12px;font-weight:600;color:#92400e;margin:0;line-height:1.5}
.co-items-list{max-height:380px;overflow-y:auto;padding-right:4px}.co-item{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid #f5f5f5}.co-item:last-child{border-bottom:0}.co-item-left{display:flex;gap:12px;flex:1;min-width:0}.co-item-img,.co-item-img-placeholder{width:56px;height:56px;border-radius:var(--co-radius);object-fit:cover;border:1px solid #f0f0f0;flex-shrink:0}.co-item-img-placeholder{display:flex;align-items:center;justify-content:center;background:var(--co-bg);font-size:10px;color:var(--co-light)}.co-item-info{flex:1;min-width:0}.co-item-name{font-size:14px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin:0 0 2px}.co-item-unit{font-size:12px;color:var(--co-light);margin:0}.co-item-qty{display:inline-flex;margin-top:4px;padding:2px 8px;border-radius:100px;background:var(--co-green-lighter);font-size:11px;font-weight:700;color:var(--co-green)}.co-item-price{font-size:14px;font-weight:900;flex-shrink:0}
.co-totals{padding-top:16px;border-top:1px solid var(--co-border)}.co-total-row{display:flex;align-items:center;justify-content:space-between;padding:6px 0;font-size:14px}.co-total-row-label{color:var(--co-mid)}.co-total-row-value{font-weight:700}.co-total-row-free{font-weight:700;color:var(--co-green-600)}.co-total-row-warning{font-weight:600;color:#d97706}.co-grand-total{display:flex;align-items:center;justify-content:space-between;padding:12px 16px;background:linear-gradient(135deg,#FEF2F3,#fff7ed);border-radius:var(--co-radius);margin-top:8px;border:1px solid #FFC9CF}.co-grand-total-label,.co-grand-total-value{font-weight:900;color:var(--co-red)}.co-grand-total-value{font-size:18px}
.co-payment-section{margin-top:20px}.co-payment-title{font-size:14px;font-weight:800;margin:0 0 12px}.co-payment-options{display:flex;flex-direction:column;gap:8px}.co-payment-option{display:flex;align-items:center;gap:12px;padding:12px 16px;border:2px solid var(--co-border);border-radius:10px;background:#fff}.co-payment-option-active{border-color:var(--co-green-600)!important;background:var(--co-green-lighter)!important}.co-payment-option-text{font-size:14px;font-weight:600;color:var(--co-mid)}
.co-btn-primary,.co-btn-secondary{width:100%;display:flex;align-items:center;justify-content:center;gap:8px;border-radius:10px;font-weight:700;cursor:pointer;transition:.15s;font-family:inherit}.co-btn-primary{padding:14px;background:var(--co-green);color:#fff;border:0;font-size:15px}.co-btn-primary:hover{background:var(--co-green-mid)}.co-btn-primary:disabled{background:#d1d5db;cursor:not-allowed}.co-btn-secondary{padding:9px 12px;background:#fff;color:var(--co-dark);border:1px solid var(--co-border);font-size:12px}.co-sticky-bottom{position:fixed;bottom:0;left:0;right:0;background:#fff;border-top:1px solid var(--co-border);padding:12px 16px;z-index:40;box-shadow:0 -2px 12px #0001;display:block}@media(min-width:1024px){.co-sticky-bottom{display:none}}.co-desktop-btn{display:none;margin-top:20px}@media(min-width:1024px){.co-desktop-btn{display:block}}
.co-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:60px 24px;min-height:400px}.co-empty-icon{width:72px;height:72px;border-radius:50%;background:var(--co-bg);display:grid;place-items:center;margin-bottom:16px;border:1px solid var(--co-border)}.co-empty-title{font-size:22px;font-weight:800;margin-bottom:8px}.co-empty-desc{font-size:14px;color:var(--co-light);margin-bottom:24px}
.co-loading-overlay{position:fixed;inset:0;background:#0008;backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;z-index:10000}.co-loading-card{background:#fff;border-radius:var(--co-radius-xl);padding:32px;display:flex;flex-direction:column;align-items:center;gap:16px;box-shadow:0 20px 60px #0003}.co-spinner{width:40px;height:40px;border:4px solid var(--co-green-light);border-top-color:var(--co-green-600);border-radius:50%;animation:co-spin .8s linear infinite}@keyframes co-spin{to{transform:rotate(360deg)}}.co-loading-text{font-size:15px;font-weight:700;color:var(--co-mid)}
`;

export default function CheckoutShared({ telecel = false }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const cartState = useSelector(state => state.cart || {});
  const customerState = useSelector(state => state.customer ?? state.customerReducer ?? state.customers ?? {});
  const customer = customerState.currentCustomer ?? customerState.customer ?? customerState.customerDetails ?? customerState.data ?? customerState.user ?? customerState.profile ?? customerState;
  const loggedIn = Boolean(customerId(customer));
  const stored = readJSON('checkoutDetails', {});
  const savedCustomer = readJSON('customer', {});
  const isAgent = String(customer?.accountType ?? savedCustomer?.accountType ?? '').toLowerCase() === 'agent';
  const accountPhone = customer?.contactNumber || customer?.ContactNumber || customer?.phone || customer?.telephone || customer?.phoneNumber || savedCustomer?.contactNumber || savedCustomer?.ContactNumber || savedCustomer?.phone || '';
  const accountName = customerNameOf(customer) || customerNameOf(savedCustomer);

  const [items, setItems] = useState(() => telecel
    ? (location.state?.items?.length ? location.state.items : readJSON('telCheckoutCart', {})?.items || cartState.cart || [])
    : (cartState.cart?.length ? cartState.cart : readJSON('cart', []) || []));
  const [recipient, setRecipient] = useState(() => {
    if (isAgent) return '';
    const name = accountName || '';
    return isGuestValue(name) ? '' : name;
  });
  const [phone, setPhone] = useState(() => isAgent ? '' : accountPhone || '');
  const [different, setDifferent] = useState(() => {
    if (isAgent) return false;
    const raw = readJSON('checkoutDifferentRecipient', false);
    return raw === true || raw === 'true';
  });
  const [note, setNote] = useState(stored.orderNote || '');

  const initialDelivery = useMemo(() => {
    if (isAgent || !loggedIn) return { address: '', fee: 0, feeDisplay: '' };
    const savedDelivery = readJSON('deliveryInfo', {}) || {};
    const candidate = readJSON('orderAddressDetails', {})?.address || savedDelivery.address || customer?.address || savedCustomer?.address || '';
    if (isGuestValue(candidate)) return { address: '', fee: 0, feeDisplay: '' };
    return {
      address: String(candidate),
      fee: Number(savedDelivery.fee) || 0,
      feeDisplay: savedDelivery.feeDisplay || '',
      isManual: Boolean(savedDelivery.isManual),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAgent, loggedIn]);
  const [delivery, setDelivery] = useState(initialDelivery);
  const defaultDeliveryAddressRef = useRef(initialDelivery.address);
  // Non-agents use Cash on Delivery exclusively. Agents retain the original
  // payment selection behavior and can choose their applicable order method.
  const [method, setMethod] = useState(() => isAgent ? (telecel ? 'Mobile Money' : '') : CASH_ON_DELIVERY);
  const [stage, setStage] = useState('form');
  const [busy, setBusy] = useState(false);
  const [auth, setAuth] = useState(false);
  const [error, setError] = useState('');
  const active = useRef(false);
  const finished = useRef(false);
  const submitting = useRef(false);
  const currentRef = useRef(null);

  const cartId = String(cartState.cartId || readJSON('cartId', '') || '').replace(/^"|"$/g, '');
  const subtotal = useMemo(() => items.reduce((sum, item) => sum + price(item) * qty(item), 0), [items]);
  const shipping = Number(delivery?.fee) || 0;

  useEffect(() => {
    if (isAgent || !loggedIn) return;
    const fallback = customer?.address || savedCustomer?.address || delivery.address;
    if (!defaultDeliveryAddressRef.current && fallback && !isGuestValue(fallback)) {
      defaultDeliveryAddressRef.current = fallback;
    }
  }, [isAgent, loggedIn, customer, savedCustomer, delivery.address]);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  useEffect(() => {
    if (!telecel && cartState.cart?.length && !finished.current) setItems(cartState.cart);
  }, [cartState.cart, telecel]);

  useEffect(() => {
    if (cartId && !items.length) dispatch(getCartById(cartId));
  }, [cartId, dispatch, items.length]);

  const hydratedRef = useRef(false);
  useEffect(() => {
    if (hydratedRef.current || !loggedIn || isAgent) return;
    let filled = false;
    if (!recipient && accountName && !different) { setRecipient(accountName); filled = true; }
    if (!phone && accountPhone) { setPhone(accountPhone); filled = true; }
    if (!delivery.address && defaultDeliveryAddressRef.current) {
      setDelivery(previous => ({ ...previous, address: defaultDeliveryAddressRef.current }));
      filled = true;
    }
    if (filled) hydratedRef.current = true;
  }, [loggedIn, isAgent, different, recipient, phone, delivery.address, accountName, accountPhone]);

  const agentResetRef = useRef(false);
  useEffect(() => {
    if (!isAgent || agentResetRef.current) return;
    agentResetRef.current = true;
    if (different) {
      setDifferent(false);
      try { localStorage.setItem('checkoutDifferentRecipient', 'false'); } catch { /* best effort */ }
    }
    if (recipient && (recipient === accountName || isGuestValue(recipient))) setRecipient('');
    if (phone && phone === accountPhone) setPhone('');
    if (delivery.address && delivery.address === defaultDeliveryAddressRef.current) {
      setDelivery({ address: '', fee: 0, feeDisplay: '' });
    }
    defaultDeliveryAddressRef.current = '';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAgent]);

  useEffect(() => {
    if (isGuestValue(recipient) && recipient) setRecipient('');
  }, [recipient]);

  const toggleRecipient = () => {
    if (busy || stage !== 'form' || isAgent) return;
    const next = !different;
    setError('');
    setDifferent(next);
    try { localStorage.setItem('checkoutDifferentRecipient', String(next)); } catch { /* best effort */ }
    if (next) {
      setRecipient('');
      setPhone('');
    } else {
      setRecipient(accountName);
      setPhone(accountPhone);
    }
  };

  const cleanSuccess = current => {
    const destination = completedOrderRoute({
      orderId: current.orderId,
      paid: false,
      paymentMode: current.checkout.PaymentMode,
      accountType: current.checkout.customerAccountType,
      telecel,
    });
    const savedCust = readJSON('customer') || (customerId(customer) ? customer : null);
    navigate(destination, {
      replace: true,
      state: {
        placed: true,
        orderId: current.orderId,
        paymentMode: current.checkout.PaymentMode,
        paymentConfirmed: false,
        totalAmount: current.checkout.totalAmount,
      },
    });
    dispatch(clearCart());
    try {
      ['cart', 'cartId', ...(telecel ? ['telCheckoutCart', 'selectedCart'] : [])]
        .forEach(key => localStorage.removeItem(key));
      if (isAgent) ['deliveryInfo', 'recentDeliveryAddresses'].forEach(key => localStorage.removeItem(key));
      if (savedCust) localStorage.setItem('customer', JSON.stringify(savedCust));
      if (!isAgent) {
        localStorage.setItem('checkoutDetails', JSON.stringify(current.checkout));
        localStorage.setItem('orderAddressDetails', JSON.stringify(current.address));
      }
    } catch { /* storage is best effort */ }
  };

  const postOrder = async current => {
    if (finished.current || current.posting) return;
    current.posting = true;
    setStage('posting');
    try {
      assertOrderDetails(current.checkout, current.address);
      const result = await dispatch(checkOutOrder({ cartId: current.checkout.Cartid, ...current.checkout })).unwrap();
      assertOrderAccepted(result);
      const addressResult = await dispatch(updateOrderDelivery(current.address)).unwrap();
      assertOrderAccepted(addressResult);
      if (!active.current || finished.current) return;
      finished.current = true;
      cleanSuccess(current);
    } catch (err) {
      if (!active.current) return;
      setError(`Order could not be placed. Reference: ${current.orderId}. ${err?.message || err || ''}`);
      setStage('support');
      message.error('Please contact support with your order reference.');
    }
  };

  const begin = async override => {
    if (submitting.current || finished.current) return;
    const account = override && customerId(override) ? override : customer;
    if (!customerId(account)) { setAuth(true); return; }

    const name = String(recipient || '').trim();
    const contact = String(phone || '').trim();
    const addressText = String(delivery?.address || '').trim();
    const paymentMode = isAgent ? method : CASH_ON_DELIVERY;
    if (!items.length || !cartId || !name || isGuestValue(name) || !contact || !addressText || isGuestValue(addressText) || !paymentMode) {
      setError(isAgent
        ? "Enter your customer's name, contact number, delivery address and select a payment method."
        : 'Check your cart, recipient name, contact number and delivery address.');
      return;
    }

    submitting.current = true;
    setBusy(true);
    setError('');
    if (!isAgent) setMethod(CASH_ON_DELIVERY);
    const orderId = generateOrderCode(telecel);
    const { checkout, delivery: address } = buildOrderDetails({
      cartId,
      customerId: customerId(account),
      orderId,
      paymentMode,
      contact,
      accountType: account.accountType,
      subtotal,
      recipientName: name,
      recipientContactNumber: contact,
      orderNote: note,
      orderDate: new Date().toISOString(),
      address: addressText,
      paymentService: 'N/A',
    });
    const current = { orderId, checkout, address, posting: false };
    currentRef.current = current;
    dispatch(saveCheckoutDetails(checkout));
    dispatch(saveAddressDetails(address));

    try {
      await dispatch(validateCart({
        cartId,
        customerid: customerId(account),
        orderDate: checkout.orderDate,
        paymentMode,
        paymentService: isAgent && telecel ? 'VODAFONE' : 'N/A',
        paymentAccountNumber: contact,
        customerAccountType: checkout.customerAccountType,
        items: items.map(item => ({
          productId: String(item.productId ?? item.productID ?? item.ProductId ?? item.id ?? ''),
          price: price(item),
          quantity: qty(item),
        })),
      })).unwrap();
      if (!active.current) return;
      await postOrder(current);
    } catch (err) {
      if (err?.isPriceUpdate) {
        dispatch(clearCart());
        setItems([]);
        setError(FRIENDLY_PRICE_UPDATE_MSG);
        setStage('form');
      } else if (err?.isAuthError || err?.authExpired) {
        setError(err?.message || 'Your session expired. Please sign in again.');
        setAuth(true);
        setStage('form');
      } else {
        setError(typeof err === 'string' ? err : (err?.message || 'Could not validate or place your order. Please try again.'));
        setStage('form');
      }
    } finally {
      submitting.current = false;
      if (active.current && !finished.current) setBusy(false);
    }
  };

  const handleAuthSuccess = account => {
    setAuth(false);
    const signedInAsAgent = String(account?.accountType || '').toLowerCase() === 'agent';
    if (customerId(account) && !signedInAsAgent) {
      const newName = customerNameOf(account);
      const newPhone = account.contactNumber || account.ContactNumber || '';
      if (!recipient && newName) setRecipient(newName);
      if (!phone && newPhone) setPhone(newPhone);
    }
    message.info('Signed in. Review the order and proceed.');
  };

  const flow = {
    items, customer, loggedIn, different, toggleRecipient, recipient, setRecipient,
    phone, setPhone, note, setNote, delivery, setDelivery, method, setMethod,
    subtotal, shipping, error, stage, busy, begin, auth, setAuth, handleAuthSuccess,
    isAgent, telecel,
  };

  return <CheckoutView flow={flow} />;
}

const money = value => `GH₵${(Number(value) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const unit = item => Number(item.unitPrice ?? item.UnitPrice ?? item.price ?? item.Price ?? 0);
const quantity = item => Number(item.quantity ?? item.Quantity ?? 1);
const productImage = item => item.imagePath && `https://testing.frankotrading.com/Media/Products_Images/${String(item.imagePath).split('\\').pop()}`;

function CheckoutView({ flow }) {
  const navigate = useNavigate();
  const [missing, setMissing] = useState(false);
  const {
    items, customer, loggedIn, different, toggleRecipient, recipient, setRecipient,
    phone, setPhone, note, setNote, delivery, setDelivery, subtotal, shipping,
    error, stage, busy, begin, auth, setAuth, handleAuthSuccess, isAgent, telecel,
  } = flow;

  const freeDelivery = Number(delivery.fee) === 0 && String(delivery.feeDisplay || '').toLowerCase().includes('free');
  const naDelivery = Number(delivery.fee) === 0 && (!delivery.feeDisplay || String(delivery.feeDisplay).toLowerCase() === 'n/a');
  const displayTotal = subtotal + shipping;
  const paymentLabel = loggedIn ? 'Place Order' : 'Register & Place Order';

  const checkout = () => {
    if (loggedIn && (!delivery.address?.trim() || !recipient?.trim() || !phone?.trim())) {
      setMissing(true);
      return;
    }
    begin();
  };

  return (
    <>
      <style>{checkoutStyles}</style>
      <div className={`co-root ${telecel ? 'co-tel' : ''}`}>
        {busy && (
          <div className="co-loading-overlay">
            <div className="co-loading-card">
              <div className="co-spinner" role="status" aria-label="Processing your order" />
              <div className="co-loading-text">Processing your order…</div>
            </div>
          </div>
        )}

        <div className="co-container">
          <div className="co-page-header">
            <div className="co-page-header-accent" />
            <div>
              <h1 className="co-page-title">{isAgent ? 'Agent Checkout' : 'Checkout'}</h1>
              <p className="co-page-count">{items.length} item{items.length === 1 ? '' : 's'} in cart</p>
            </div>
            <div className="co-page-header-line" />
          </div>

          {error && (
            <div className="co-warning-banner" role="alert">
              <ExclamationTriangleIcon style={{ width: 18, height: 18, color: '#d97706', flexShrink: 0 }} />
              <p>{error}</p>
            </div>
          )}

          {!items.length ? (
            <div className="co-empty">
              <div className="co-empty-icon"><ShoppingBagIcon style={{ width: 36, height: 36, color: '#888' }} /></div>
              <div className="co-empty-title">Your cart is empty</div>
              <div className="co-empty-desc">Add items to your cart to proceed with checkout.</div>
              <button className="co-btn-primary" style={{ maxWidth: 280 }} onClick={() => navigate('/')}>Continue Shopping</button>
            </div>
          ) : (
            <div className="co-layout">
              <div className="co-sidebar">
                <div className="co-card">
                  <div className="co-card-header">
                    <h3 className="co-card-title">{isAgent ? "Customer's Delivery Details" : 'Delivery Details'}</h3>
                    <div className="co-section-accent"><div className="co-section-accent-bar" /><div className="co-section-accent-line" /></div>
                  </div>
                  <div className="co-card-body">
                    {!loggedIn && (
                      <div className="co-auth-banner">
                        <div className="co-auth-banner-icon"><LockClosedIcon style={{ width: 18, height: 18, color: '#006738' }} /></div>
                        <div className="co-auth-banner-copy">
                          <p className="co-auth-banner-title">Register to place this order</p>
                          <p className="co-auth-banner-desc">No customer account is signed in. You’ll be asked to register or sign in before the order can be placed.</p>
                          <button className="co-auth-banner-btn" onClick={() => setAuth(true)}>Register now</button>
                        </div>
                      </div>
                    )}

                    {!isAgent && (
                      <>
                        <div
                          className="co-toggle-wrap"
                          role="switch"
                          aria-checked={different}
                          tabIndex={0}
                          onClick={toggleRecipient}
                          onKeyDown={event => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              toggleRecipient();
                            }
                          }}
                        >
                          <div className="co-toggle-left">
                            <UserIcon style={{ width: 16, height: 16, color: '#888' }} />
                            <span>Someone else is receiving this order?</span>
                          </div>
                          <div className={`co-toggle-track ${different ? 'co-toggle-track-on' : 'co-toggle-track-off'}`}>
                            <div className={`co-toggle-knob ${different ? 'co-toggle-knob-on' : ''}`} />
                          </div>
                        </div>
                        {different && (
                          <div className="co-warning-banner">
                            <ExclamationTriangleIcon style={{ width: 16, height: 16, color: '#d97706', flexShrink: 0 }} />
                            <p>Enter the recipient’s name and contact number below.</p>
                          </div>
                        )}
                      </>
                    )}

                    <CheckoutForm
                      customerName={recipient}
                      setCustomerName={setRecipient}
                      customerNumber={phone}
                      setCustomerNumber={setPhone}
                      phoneLocked={false}
                      deliveryInfo={delivery}
                      setDeliveryInfo={setDelivery}
                      orderNote={note}
                      setOrderNote={setNote}
                      locations={locations}
                      customerAccountType={customer?.accountType}
                      isAuthenticated={loggedIn}
                      customerAccountId={customer ? customerId(customer) : null}
                    />
                  </div>
                </div>
              </div>

              <div className="co-main">
                <div className="co-card">
                  <div className="co-card-header">
                    <h3 className="co-card-title">Order Summary</h3>
                    <div className="co-section-accent"><div className="co-section-accent-bar" /><div className="co-section-accent-line" /></div>
                  </div>
                  <div className="co-card-body">
                    <div className="co-items-list">
                      {items.map((item, index) => (
                        <div key={item.productId || item.id || index} className="co-item">
                          <div className="co-item-left">
                            <div>
                              {productImage(item) ? (
                                <img
                                  loading="lazy"
                                  decoding="async"
                                  src={productImage(item)}
                                  alt={item.productName || item.ProductName || 'Product'}
                                  className="co-item-img"
                                  onError={event => {
                                    event.currentTarget.style.display = 'none';
                                    if (event.currentTarget.nextSibling) event.currentTarget.nextSibling.style.display = 'flex';
                                  }}
                                />
                              ) : null}
                              <div className="co-item-img-placeholder" style={productImage(item) ? { display: 'none' } : {}}>No Image</div>
                            </div>
                            <div className="co-item-info">
                              <p className="co-item-name">{item.productName || item.ProductName || 'Product'}</p>
                              <p className="co-item-unit">Unit: {money(unit(item))}</p>
                              <span className="co-item-qty">Qty {quantity(item)}</span>
                            </div>
                          </div>
                          <span className="co-item-price">{money(unit(item) * quantity(item))}</span>
                        </div>
                      ))}
                    </div>

                    <div className="co-totals">
                      <div className="co-total-row">
                        <span className="co-total-row-label">Subtotal</span>
                        <span className="co-total-row-value">{money(subtotal)}</span>
                      </div>
                      <div className="co-total-row">
                        <span className="co-total-row-label">Shipping Fee</span>
                        {freeDelivery ? <span className="co-total-row-free">FREE DELIVERY</span>
                          : naDelivery ? <span className="co-total-row-warning">{isAgent ? 'Agent delivery' : 'Delivery charges apply'}</span>
                          : shipping > 0 ? <span className="co-total-row-value">{money(shipping)}</span>
                          : <span className="co-total-row-warning">Select location</span>}
                      </div>
                      <div className="co-grand-total">
                        <span className="co-grand-total-label">Total Amount</span>
                        <span className="co-grand-total-value">{money(displayTotal)}</span>
                      </div>
                    </div>

                    <Divider style={{ margin: '20px 0' }} />

                    <div className="co-payment-section">
                      <p className="co-payment-title">Payment Method</p>
                      <div className="co-payment-options">
                        {!isAgent ? (
                          <label className="co-payment-option co-payment-option-active">
                            <Radio checked disabled />
                            <span className="co-payment-option-text">Cash on Delivery</span>
                          </label>
                        ) : (
                          <Radio.Group
                            value={flow.method}
                            onChange={event => flow.setMethod(event.target.value)}
                            style={{ width: '100%' }}
                          >
                            <div className="co-payment-options">
                              {!telecel && ['Cash on Delivery', 'Pick Up', 'Paid Already'].map(option => (
                                <label className={`co-payment-option ${flow.method === option ? 'co-payment-option-active' : ''}`} key={option}>
                                  <Radio value={option} />
                                  <span className="co-payment-option-text">{option}</span>
                                </label>
                              ))}
                              {telecel && <p className="co-payment-option-text">Telecel checkout payment is managed separately.</p>}
                            </div>
                          </Radio.Group>
                        )}
                      </div>
                     
                    </div>

                    <div className="co-desktop-btn">
                      <button className="co-btn-primary" onClick={checkout} disabled={busy || stage !== 'form'}>
                        <ShoppingBagIcon style={{ width: 20, height: 20 }} />
                        {paymentLabel}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {!!items.length && (
          <div className="co-sticky-bottom">
            <button className="co-btn-primary" onClick={checkout} disabled={busy || stage !== 'form'}>
              <ShoppingBagIcon style={{ width: 20, height: 20 }} />
              {paymentLabel}
            </button>
          </div>
        )}

        <Modal
          open={missing}
          centered
          onCancel={() => setMissing(false)}
          title="Complete Required Fields"
          footer={<button className="co-btn-primary" onClick={() => setMissing(false)}>Got It</button>}
        >
          {isAgent
            ? "Please provide your customer's name, contact number and delivery address."
            : 'Please provide the recipient name, contact number and delivery address.'}
        </Modal>

        <Modal
          open={stage === 'posting'}
          centered
          footer={null}
          closable={false}
          maskClosable={false}
          styles={{ content: { background: '#EFFEF7', borderRadius: 20 } }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, textAlign: 'center', padding: 12 }}>
            <CheckCircleSolid style={{ width: 50, height: 50, color: '#00914E', margin: 'auto' }} />
            <h3 style={{ fontSize: 20, fontWeight: 800, margin: 0, color: '#006738' }}>Placing your order…</h3>
            <p style={{ color: '#4b5563', margin: 0 }}>Finalizing your cash-on-delivery order.</p>
          </div>
        </Modal>

        <Modal
          open={stage === 'support'}
          centered
          footer={null}
          closable
          onCancel={() => setMissing(false)}
          title="Order needs assistance"
        >
          <p>{error || 'Your order could not be completed. Please try again or contact customer service.'}</p>
        </Modal>

        <AuthModal
          open={auth}
          onClose={() => setAuth(false)}
          onSuccess={handleAuthSuccess}
          currentCustomer={customer}
          initialMode="signup"
          autoLoginAfterSignup
          notice="Create an account or sign in before placing your order."
        />
      </div>
    </>
  );
}
