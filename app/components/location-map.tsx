"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import { NAVER_MAP_URL, STORE_ADDRESS, STORE_INFO, STORE_NAME } from "../lib/site-info";

type MapInstance = { destroy: () => void };
type MapsApi = {
  LatLng: new (lat: number, lng: number) => object;
  Map: new (element: HTMLElement, options: object) => MapInstance;
  Marker: new (options: object) => { setMap: (map: null) => void };
};

/**
 * 네이버 지도(Dynamic Map). 네이버 클라우드 플랫폼 Maps의 Client ID를 NEXT_PUBLIC_NAVER_MAP_CLIENT_ID 에 넣으면 보입니다.
 * 위치는 store-info.json location(네이버 장소 좌표)을 그대로 써서 주소 검색(Geocoding)이 필요 없습니다.
 * 키가 없거나 불러오지 못하면 주소와 "네이버 지도에서 보기" 링크를 보여 줍니다.
 */
export default function LocationMap() {
  const key = process.env.NEXT_PUBLIC_NAVER_MAP_CLIENT_ID;
  const container = useRef<HTMLDivElement>(null);
  const instance = useRef<{ map: MapInstance; marker: { setMap: (map: null) => void } } | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  // 지도 스크립트가 준비되면(다른 페이지에서 이미 받아 둔 경우 포함) 가게 좌표로 지도를 그립니다.
  function draw() {
    const maps = (window as Window & { naver?: { maps: MapsApi } }).naver?.maps;
    if (!container.current || instance.current) return;
    if (!maps?.Map) {
      setFailed(true);
      return;
    }
    const center = new maps.LatLng(STORE_INFO.location.lat, STORE_INFO.location.lng);
    const map = new maps.Map(container.current, { center, zoom: 17, zoomControl: true, scrollWheel: false });
    instance.current = { map, marker: new maps.Marker({ position: center, map, title: STORE_NAME }) };
    setLoaded(true);
  }
  useEffect(() => () => {
    instance.current?.marker.setMap(null);
    instance.current?.map.destroy();
    instance.current = null;
  }, []);

  return <div className="location-map">
    {key && <Script id="naver-location-map" src={`https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${encodeURIComponent(key)}`} onReady={draw} onError={() => setFailed(true)} />}
    <div ref={container} className="location-map-canvas" role="region" aria-label={`${STORE_NAME} 위치 지도`} />
    {!loaded && <div className="location-map-placeholder"><MapPin size={30} /><strong>{STORE_NAME}</strong><p>{STORE_ADDRESS}</p>{key && !failed && <span role="status">지도를 불러오는 중입니다.</span>}<a href={NAVER_MAP_URL} target="_blank" rel="noopener noreferrer">네이버 지도에서 위치 보기 ↗</a></div>}
  </div>;
}
