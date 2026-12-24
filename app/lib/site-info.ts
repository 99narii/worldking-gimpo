import storeInfo from "./store-info.json";

export const STORE_INFO = storeInfo;
export const STORE_NAME = storeInfo.name;
export const STORE_ADDRESS = storeInfo.address;
/** 네이버 지도의 월드킹 김포점 장소 페이지 (https://naver.me/GUT243WL) */
export const NAVER_MAP_URL = `https://map.naver.com/p/entry/place/${storeInfo.naverPlaceId}`;
