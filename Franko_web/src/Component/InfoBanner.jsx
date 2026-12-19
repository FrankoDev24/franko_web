import { peekPublicRead } from "../utils/publicReadCache";
import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { getHomePageAdvertisment } from "../Redux/Slice/advertismentSlice";

const InfoBanner = () => {
  const dispatch = useDispatch();
  const { advertisments } = useSelector((state) => state.advertisment);
  const backendBaseURL = "https://testing.frankotrading.com";
  const targetFileId = "dceed369-a7fe-4058-8e62-5ab61df74514";

  const [homePageAd, setHomePageAd] = useState(() => {
    const response = peekPublicRead({ endpoint: '/Advertisement/GetAdvertisment', AdsName: 'Home Page' });
    const rows = Array.isArray(response?.data) ? response.data : response?.data?.data;
    return (Array.isArray(rows) ? rows : []).find(ad => ad.fileId === targetFileId) || null;
  });

  useEffect(() => {
    dispatch(getHomePageAdvertisment("Home Page"));
  }, [dispatch]);

  useEffect(() => {
    const matchingAd = (Array.isArray(advertisments) ? advertisments : []).find((ad) => ad.fileId === targetFileId);
    if (matchingAd) {
      setHomePageAd(matchingAd);
    }
  }, [advertisments]);

  const imageUrl = homePageAd?.fileName
    ? `${backendBaseURL}/Media/Ads/${String(homePageAd.fileName).split("\\").pop()}`
    : "https://via.placeholder.com/1200x400";

  return (
    <div className="mx-auto px-4 md:px-8 mt-3">
      <a
        href={homePageAd?.adsNote || "#"}
        className="block relative h-full overflow-hidden rounded-lg shadow-lg group"
      >
        <img loading="lazy" decoding="async"
          src={imageUrl}
          alt="Advertisement Banner"
          width={1200}
          height={400}
          className="w-full h-auto object-cover transition-transform duration-300 group-hover:scale-105"
        />
      </a>
    </div>
  );
};

export default InfoBanner;