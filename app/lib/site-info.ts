import storeInfo from "./store-info.json";

export const STORE_INFO = storeInfo;
export const STORE_NAME = storeInfo.name;
export const STORE_ADDRESS = storeInfo.address;
export const NAVER_MAP_URL = `https://map.naver.com/p/search/${encodeURIComponent(storeInfo.mapQuery)}`;
