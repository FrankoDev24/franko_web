import { peekPublicRead } from "../utils/publicReadCache";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { Splide, SplideSlide } from "@splidejs/react-splide";
import "@splidejs/react-splide/css";

import { getBannerPageAdvertisment } from "../Redux/Slice/advertismentSlice";
import ban from "../assets/banner.jpg";

const backendBaseURL = "https://testing.frankotrading.com";

export default function Carousel() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const splideRef = useRef(null);

  const cachedBanner = peekPublicRead({ endpoint: '/Advertisement/GetAdvertisment', AdsName: 'Banner' });
  const [loading, setLoading] = useState(() => !cachedBanner);
  const [ads, setAds] = useState(() => {
    const rows = Array.isArray(cachedBanner?.data) ? cachedBanner.data : cachedBanner?.data?.data;
    return Array.isArray(rows) ? rows.slice(1) : [];
  });
  const [heightRatio, setHeightRatio] = useState(0.0);

  useEffect(() => {
    const img = new Image();
    img.src = ban;
    img.onload = () => {
      const r = img.naturalHeight / img.naturalWidth;
      setHeightRatio(Number.isFinite(r) && r > 0 ? r : 0.5625);
    };
    img.onerror = () => setHeightRatio(0.5625);
  }, []);

  useEffect(() => {
    let mounted = true;
    dispatch(getBannerPageAdvertisment())
      .then((res) => {
        if (!mounted) return;
        setAds(Array.isArray(res?.payload) ? res.payload : []);
      })
      .finally(() => mounted && setLoading(false));

    return () => {
      mounted = false;
    };
  }, [dispatch]);

  const filteredAds = useMemo(
    () => (ads || []).filter((ad) => ad?.index !== 0),
    [ads]
  );

  const handleBannerClick = (adsNote) => {
    if (!adsNote || adsNote === "#") return;

    if (adsNote.startsWith("http")) {
      window.location.assign(adsNote);
      return;
    }

    navigate(adsNote);
  };

  const startAutoplay = () => {
    const splide = splideRef.current?.splide;
    const autoplay = splide?.Components?.Autoplay;
    if (autoplay && autoplay.isPaused()) autoplay.play();
  };

  const renderSplide = (isMobile) => {
    // Keep the static banner (with reserved aspect ratio) whenever there is
    // nothing to slide — an empty Splide collapses and shifts the whole page.
    if (!heightRatio || filteredAds.length === 0) {
      return (
        <img
          src={ban}
          alt="Franko Trading"
          width={1600}
          height={645}
          className="w-full h-full object-cover rounded-lg"
        />
      );
    }

    const options = {
      type: "fade",
      rewind: true,
      arrows: false,
      pagination: true,
      autoplay: true,
      interval: isMobile ? 2500 : 4500,
      speed: 800,
      pauseOnHover: true,
      pauseOnFocus: true,
      resetProgress: false,
      easing: "cubic-bezier(0.25, 0.46, 0.45, 0.94)",
      heightRatio,
      autoHeight: false,
    };

    return (
      <>
        <style>{`
          .carousel-container * {
            font-family: 'Plus Jakarta Sans', sans-serif;
          }

          .carousel-container .splide,
          .carousel-container .splide__track,
          .carousel-container .splide__list,
          .carousel-container .splide__slide {
            height: 100%;
          }

          .banner-slide {
            position: relative;
            overflow: hidden;
          }

          .banner-media {
            width: 100%;
            height: 100%;
            object-fit: cover;
            display: block;
            border-radius: 0.5rem;
          }

          .carousel-shop-btn {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            height: 38px;
            padding: 0 14px;
            font-size: 13px;
            font-weight: 600;
            color: #fff;
            background: #BF1E30;
            border: none;
            border-radius: 4px;
            cursor: pointer;
            transition: all 0.15s ease;
            box-shadow: 0 2px 10px rgba(220, 38, 38, 0.25);
            z-index: 12;
          }
          .carousel-shop-btn:hover { background: #A51A28; }

          @media (max-width: 640px) {
            .carousel-shop-btn { height: 34px; padding: 0 12px; font-size: 12px; }
          }
        `}</style>

        <Splide
          ref={splideRef}
          options={options}
          onMounted={() => startAutoplay()}
          onMove={() => startAutoplay()}
        >
          {/* Fetched Ads Only */}
          {filteredAds.map((ad, index) => {
            const file = String(ad?.fileName || "").split("\\").pop();
            const imageUrl = `${backendBaseURL}/Media/Ads/${file}`;

            return (
              <SplideSlide key={ad?.id ?? index} className="banner-slide">
                <div
                  onClick={() => handleBannerClick(ad?.adsNote)}
                  className="w-full h-full cursor-pointer relative"
                >
                  <img
                    src={imageUrl}
                    loading={index === 0 ? "eager" : "lazy"}
                    fetchPriority={index === 0 ? "high" : "auto"}
                    decoding="async"
                    alt="Franko Trading"
                    className="banner-media shadow-lg"
                    onError={(e) => (e.currentTarget.src = ban)}
                  />

                  {ad?.adsNote && (
                    <div className="absolute bottom-2 left-2 sm:bottom-4 sm:left-6 z-10">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleBannerClick(ad?.adsNote);
                        }}
                        className="carousel-shop-btn"
                      >
                        Shop Now
                      </button>
                    </div>
                  )}
                </div>
              </SplideSlide>
            );
          })}
        </Splide>
      </>
    );
  };

  return (
    <div className="mx-auto p-1 md:p-2 carousel-container">
      <div className="flex flex-col md:flex-row relative bg-gray-30">
        {/* Desktop */}
        <div className="hidden md:block w-full">
          {loading ? (
            <img src={ban} alt="Franko Trading" width={1600} height={645} className="w-full h-full object-cover rounded-lg" />
          ) : (
            renderSplide(false)
          )}
        </div>

        {/* Mobile */}
        <div className="md:hidden w-full relative">
          {loading ? (
            <img src={ban} alt="Franko Trading" width={1600} height={645} className="w-full h-full object-cover rounded-lg" />
          ) : (
            renderSplide(true)
          )}
        </div>
      </div>
    </div>
  );
}