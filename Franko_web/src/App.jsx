import ProductDetailSkeleton from "./Component/ProductDetailSkeleton";
import { productPageModule } from "./utils/productPageModule";
import { appStorage as localStorage } from "./utils/secureLocalStorageInit";
import { lazy, Suspense, useState, useEffect, useRef } from "react";
import { Routes, Route, Navigate, useNavigate, useLocation } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { logoutCustomer } from "./Redux/Slice/customerSlice";

/* ==================== COMPONENTS ==================== */
import Nav from "./Component/Nav/Navbar";
import NoInternetPage from "./Component/NoInternet";
import ScrollToTop from "./Pages/ScrollToTop";

/* ==================== PUBLIC PAGES (CUSTOMER) ==================== */
const Home = lazy(() => import("./Pages/Home"));
// Static pages are route-lazy so their code (and shared vendors such as
// react-helmet / antd's Table) never lands in the initial bundle.
const About = lazy(() => import("./Pages/About"));
const Contact = lazy(() => import("./Pages/Contact"));
const BrandsPage = lazy(() => import("./Pages/Brands"));
const ShowroomProductsPage = lazy(() => import("./Pages/ShowRooomProducts"));
const Phones = lazy(() => import("./Pages/Phones"));
const ProductDescription = lazy(productPageModule);
const Cart = lazy(() => import("./Pages/Cart"));
const Laptops = lazy(() => import("./Pages/Laptops"));
const Fridge = lazy(() => import("./Pages/Fridge"));
const Television = lazy(() => import("./Pages/Television"));
const Speakers = lazy(() => import("./Pages/Speaker"));
const Accessories = lazy(() => import("./Pages/Accessories"));
const Appliances = lazy(() => import("./Pages/Appliances"));
const Combo = lazy(() => import("./Pages/Combo"));
const Airconditioners = lazy(() => import("./Pages/AC"));
const Checkout = lazy(() => import("./Pages/Checkout"));
const OrderReceived = lazy(() => import("./Pages/OrderReceived"));
const Locations = lazy(() => import("./Pages/Locations"));
const Cancellation = lazy(() => import("./Pages/OrderCancelled"));
const Account = lazy(() => import("./Pages/Account"));
const Products = lazy(() => import("./Pages/Products"));
const Terms = lazy(() => import("./Pages/Terms"));
// import PhoneSpeed from "./Pages/PhoneSpeed";
const Speed = lazy(() => import("./Pages/Speed"));
// import TelCheckout from "./Pages/TelCheckout";



const OrderHistory = lazy(() => import("./Pages/OrderHistory"));
const Wishlist = lazy(() => import("./Pages/Wishlist"));
const OrderSuccess = lazy(() => import("./Pages/OrderSucess"));

/* ==================== AGENT PAGES ==================== */
const AgentPage = lazy(() => import("./Pages/Agents/AgentPage/AgentPage"));
const AgentDashboard = lazy(() => import("./Pages/Agents/AgentPage/AgentDashboard"));
const AgentOrders = lazy(() => import("./Pages/Agents/AgentPage/AgentOrders"));
const CTP001ProductsPage = lazy(() => import("./Pages/Agents/AgentPage/CTP001ProductsPage"));

/* ═══════════════════════════════════════════════════════════════
   ROUTES THAT RENDER WITHOUT THE MAIN NAVBAR
═══════════════════════════════════════════════════════════════ */
const NAVBAR_HIDDEN_PREFIXES = ["/telecel-blackfriday", "/tel-cart", "/tel-checkout"];

const shouldHideNavbar = (pathname) =>
  NAVBAR_HIDDEN_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

/* ═══════════════════════════════════════════════════════════════
   SAFE STORAGE HELPERS
═══════════════════════════════════════════════════════════════ */
const safeGetFromStorage = (key) => {
  try {
    const data = localStorage.getItem(key);
    if (!data) return null;
    if (typeof data === "object" && data !== null) return data;
    if (typeof data === "string" && data === "[object Object]") {
      localStorage.removeItem(key);
      return null;
    }
    if (typeof data === "string") {
      try { return JSON.parse(data); } catch { return null; }
    }
    return data;
  } catch {
    return null;
  }
};

const safeSetToStorage = (key, value) => {
  try {
    if (!value) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch (e) { console.error(`Error setting ${key} to storage:`, e); }
};

const cleanupCorruptedEntries = () => {
  try {
    ["customer", "user", "loginTime", "lastActivity"].forEach((key) => {
      const data = safeGetFromStorage(key);
      if (typeof data === "string" && data === "[object Object]") {
        localStorage.removeItem(key);
      }
    });
  } catch (e) { console.error("Error cleaning up entries:", e); }
};

cleanupCorruptedEntries();

const getUserRole = () => {
  try {
    const customer = safeGetFromStorage("customer");
    const user = safeGetFromStorage("user");
    if (!customer && !user) return null;
    if (user?.position === "agent") return "agent";
    if (customer?.isAgent === true) return "agent";
    return customer?.accountType || null;
  } catch { return null; }
};

/* ═══════════════════════════════════════════════════════════════
   AUTHENTICATION CHECKER COMPONENT
═══════════════════════════════════════════════════════════════ */
const AuthenticationChecker = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const customer = useSelector((state) => state.customer.currentCustomer);

  useEffect(() => {
    const checkAuthState = () => {
      try {
        if (customer && (!customer.accessToken || customer.accessToken === "")) {
          dispatch(logoutCustomer());
          safeSetToStorage("customer", null);
          navigate("/", { replace: true });
          return;
        }
        const storedCustomer = safeGetFromStorage("customer");
        if (customer && !storedCustomer) {
          safeSetToStorage("customer", customer);
        }
      } catch {
        cleanupCorruptedEntries();
      }
    };
    checkAuthState();
    const interval = setInterval(checkAuthState, 30000);
    return () => clearInterval(interval);
  }, [customer, dispatch, navigate]);

  return null;
};

/* ═══════════════════════════════════════════════════════════════
   PROTECTED ROUTE COMPONENT
═══════════════════════════════════════════════════════════════ */
const ProtectedRoute = ({ children, allowedRoles = [] }) => {
  const userRole = getUserRole();
  if (!userRole || !allowedRoles.includes(userRole)) {
    return <Navigate to="/" replace />;
  }
  return children;
};

/* ═══════════════════════════════════════════════════════════════
   STORAGE & ACTIVITY MANAGER COMPONENT
═══════════════════════════════════════════════════════════════ */
const StorageManager = () => {
  useEffect(() => {
    cleanupCorruptedEntries();
    const updateActivity = () => {
      localStorage.setItem("lastActivityTimestamp", Date.now().toString());
    };
    updateActivity();
    let throttleTimer;
    const handleActivity = () => {
      if (throttleTimer) return;
      throttleTimer = setTimeout(() => {
        updateActivity();
        throttleTimer = null;
      }, 3000);
    };
    const activeEvents = ['mousemove', 'keydown', 'scroll', 'click', 'touchstart'];
    activeEvents.forEach(evt => window.addEventListener(evt, handleActivity, { passive: true }));
    const cleanupInterval = setInterval(() => {
      cleanupCorruptedEntries();
    }, 10 * 60 * 1000);
    const handleBeforeUnload = () => {
      try {
        const customer = safeGetFromStorage("customer");
        const user = safeGetFromStorage("user");
        if (customer && (!customer.accessToken || customer.accessToken === "")) safeSetToStorage("customer", null);
        if (user && (!user.accessToken || user.accessToken === "")) {
          safeSetToStorage("user", null);
          safeSetToStorage("loginTime", null);
          safeSetToStorage("lastActivity", null);
        }
      } catch (e) { console.error("Cleanup error:", e); }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      activeEvents.forEach(evt => window.removeEventListener(evt, handleActivity));
      if (throttleTimer) clearTimeout(throttleTimer);
      clearInterval(cleanupInterval);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, []);
  return null;
};

/* ═══════════════════════════════════════════════════════════════
   MAIN APP COMPONENT
   KEY CHANGE: Product route is now slug-based
   - New URL: /product/samsung-galaxy-a56-5g
   - Old UUID URLs automatically redirect via ProductDescription
   - No backend change required
═══════════════════════════════════════════════════════════════ */
// The initial document PageView is sent by index.html. Track client-side
// navigations separately for the newly added pixel, without double counting the
// first render (including React StrictMode's development effect replay).
function MetaPageViews() {
  const { pathname, search } = useLocation();
  const lastPage = useRef(null);
  useEffect(() => {
    const page = pathname + search;
    if (lastPage.current !== null && lastPage.current !== page && typeof window.fbq === "function") {
      window.fbq("trackSingle", "1039651225691142", "PageView");
    }
    lastPage.current = page;
  }, [pathname, search]);
  return null;
}

/* ═══════════════════════════════════════════════════════════════
   BRONYA AKYEDEE PROMO MODAL
   Shown once per browser while the promo window is open.
   Never on the promo page itself, never after the promo ends.
═══════════════════════════════════════════════════════════════ */
const PROMO_MODAL_SEEN_KEY = "bronyaPromoModalSeen";
const PROMO_ROUTE = "/bronya-akyɛdeɛ";
const PROMO_END = Date.parse("2026-12-26T00:00:00Z"); // same window as Pages/Speed.jsx

const BronyaPromoModal = () => {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);

  // Open once per browser. The "seen" flag is written at open time (not while
  // scheduling) so React StrictMode's double effect in development cannot
  // consume the flag without ever showing the modal.
  useEffect(() => {
    if (Date.now() >= PROMO_END) return undefined;
    if (safeGetFromStorage(PROMO_MODAL_SEEN_KEY)) return undefined;
    const timer = setTimeout(() => {
      safeSetToStorage(PROMO_MODAL_SEEN_KEY, "1");
      setIsOpen(true);
    }, 700);
    return () => clearTimeout(timer);
  }, []);

  // Lock scroll + Escape to close while the modal is open.
  useEffect(() => {
    if (!isOpen) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event) => { if (event.key === "Escape") setIsOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const goToDeals = () => {
    setIsOpen(false);
    navigate(PROMO_ROUTE);
  };

  return (
    <div
      className="fixed inset-0 z-[9998] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bronya-promo-title"
    >
      <style>{`
        @keyframes bronyaModalIn { from { transform: translateY(14px) scale(.96); opacity: 0; } to { transform: none; opacity: 1; } }
        .bronya-modal-card { animation: bronyaModalIn 0.3s cubic-bezier(0.22, 1, 0.36, 1); }
        @media (prefers-reduced-motion: reduce) { .bronya-modal-card { animation: none !important; } }
      `}</style>

      <div className="absolute inset-0 bg-black/60" onClick={() => setIsOpen(false)} aria-hidden="true" />

      <div
        className="bronya-modal-card relative w-full max-w-[380px] overflow-hidden rounded-lg border shadow-2xl"
        style={{
          background: "linear-gradient(110deg,#004727 0%,#006738 55%,#006738 100%)",
          borderColor: "rgba(248,192,80,.45)",
        }}
      >
        {/* Red/gold accent bar — same as the Bronya hero */}
        <div className="h-[4px]" style={{ background: "linear-gradient(90deg,#BF1E30,#F8C050,#BF1E30)" }} />
        <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full opacity-10" style={{ background: "#F8C050" }} />

        <button
          type="button"
          onClick={() => setIsOpen(false)}
          aria-label="Close promo popup"
          className="absolute right-2 top-3 z-10 p-1 text-xl leading-none text-white/70 hover:text-white"
        >
          ×
        </button>

        <div className="relative px-5 pb-5 pt-4 text-white">
          <div className="flex flex-wrap items-center gap-1.5 pr-6">
            <span className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider" style={{ background: "#BF1E30" }}>
              Dec 23–25, 2026
            </span>
            <span className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider" style={{ background: "rgba(248,192,80,.2)", color: "#F8C050" }}>
              Up to 40% off
            </span>
          </div>

          <h2 id="bronya-promo-title" className="mt-2.5 text-lg font-extrabold leading-snug">
            Franko <span style={{ color: "#F8C050" }}>Bronya Akyɛdeɛ</span> is ongoing!
          </h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-white/85">
            Shop more and pay less this Christmas. Enjoy up to 40% off selected products from
            December 23rd–25th, 2026, with free delivery within Accra &amp; Kumasi on online orders.
          </p>

          <button
            type="button"
            onClick={goToDeals}
            className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded px-4 py-3 text-sm font-extrabold transition active:scale-[0.98]"
            style={{ background: "#F8C050", color: "#181818" }}
          >
            Shop Bronya Akyɛdeɛ deals →
          </button>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="mt-2.5 w-full py-1 text-xs font-semibold text-white/70 underline-offset-2 hover:text-white hover:underline"
          >
            Maybe later
          </button>
        </div>
      </div>
    </div>
  );
};

function App() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const { pathname } = useLocation();

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  if (!isOnline) {
    return <NoInternetPage />;
  }

  return (
    <>
      <MetaPageViews />
      <StorageManager />
      <AuthenticationChecker />
      {!shouldHideNavbar(pathname) && <Nav />}
      <ScrollToTop />
      <BronyaPromoModal />

      <Suspense key={pathname} fallback={pathname.startsWith("/product/") ? <ProductDetailSkeleton /> : null}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/about" element={<About />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/phones" element={<Phones />} />
        <Route path="/computers" element={<Laptops />} />
        <Route path="/refrigerator" element={<Fridge />} />
        <Route path="/television" element={<Television />} />
        <Route path="/speakers" element={<Speakers />} />
        <Route path="/accessories" element={<Accessories />} />
        <Route path="/appliances" element={<Appliances />} />
        <Route path="/washing-machine" element={<Combo />} />
        <Route path="/air-condition" element={<Airconditioners />} />
        <Route path="/cart/:cartId" element={<Cart />} />

        {/* ═══════════════════════════════════════════════════
            PRODUCT ROUTE - SLUG MIGRATION
            New canonical path uses product-name slug:
              /product/samsung-galaxy-a56-5g

            Legacy UUID path continues to work and is handled
            inside ProductDescription with a client-side redirect
            + server 301 (see SEO_MIGRATION_GUIDE.md).
            Keep the single route below - it matches BOTH
            slugs and UUIDs (UUID = just another string).
        ═══════════════════════════════════════════════════ */}
        <Route path="/product/:slug" element={<Suspense key={pathname} fallback={<ProductDetailSkeleton />}><ProductDescription /></Suspense>} />

        <Route path="showroom/:showRoomID" element={<ShowroomProductsPage />} />
        <Route path="/order-history" element={<OrderHistory />} />
        <Route path="/wishlist" element={<Wishlist />} />
        <Route path="/brand/:brandId" element={<BrandsPage />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/products" element={<Products />} />
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/order-received" element={<OrderReceived />} />
        <Route path="/order-success/:orderId" element={<OrderSuccess />} />
        <Route path="/account" element={<Account />} />
        <Route path="/bronya-akyɛdeɛ" element={<Speed />} />
        {/* <Route path="/telecel-blackfriday" element={<PhoneSpeed />} /> 
        <Route path="/tel-checkout" element={<TelCheckout />} /> */}

        <Route path="/shops" element={<Locations />} />
        <Route path="/order-cancelled" element={<Cancellation />} />

        <Route path="/agent/*" element={<ProtectedRoute allowedRoles={["agent"]}><AgentPage /></ProtectedRoute>} />
        <Route path="/agent/dashboard" element={<ProtectedRoute allowedRoles={["agent"]}><AgentPage><AgentDashboard /></AgentPage></ProtectedRoute>} />
        <Route path="/agent/orders" element={<ProtectedRoute allowedRoles={["agent"]}><AgentPage><AgentOrders /></AgentPage></ProtectedRoute>} />
        <Route path="/agent/order-placement" element={<ProtectedRoute allowedRoles={["agent"]}><AgentPage><CTP001ProductsPage /></AgentPage></ProtectedRoute>} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
      </Suspense>
    </>
  );
}

export default App;
