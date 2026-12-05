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
  Service: { Status: { OK: unknown }; geocode: (options: { query: string }, callback: (status: unknown, response: { v2?: { addresses?: { x: string; y: string }[] } }) => void) => void };
};

export default function LocationMap() {
  const key = process.env.NEXT_PUBLIC_NAVER_MAP_CLIENT_ID;
  const container = useRef<HTMLDivElement>(null);
  const [sdkReady, setSdkReady] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!key) return;
    const timer = window.setTimeout(() => setFailed(true), 15000);
    if (!sdkReady) return () => clearTimeout(timer);
    let disposed = false;
    let map: MapInstance | undefined;
    let marker: { setMap: (map: null) => void } | undefined;
    const maps = (window as Window & { naver?: { maps: MapsApi } }).naver?.maps;
    if (maps?.Service) {
      maps.Service.geocode({ query: STORE_INFO.mapQuery }, (status, response) => {
        if (disposed || !container.current) return;
        clearTimeout(timer);
        const address = response?.v2?.addresses?.[0];
        if (status !== maps.Service.Status.OK || !address || !Number.isFinite(Number(address.y)) || !Number.isFinite(Number(address.x))) {
          setFailed(true);
          return;
        }
        const center = new maps.LatLng(Number(address.y), Number(address.x));
        map = new maps.Map(container.current, { center, zoom: 17, zoomControl: true, scrollWheel: false });
        marker = new maps.Marker({ position: center, map, title: STORE_NAME });
        setLoaded(true);
        setFailed(false);
      });
    }
    return () => { disposed = true; clearTimeout(timer); marker?.setMap(null); map?.destroy(); };
  }, [key, sdkReady]);

  return <div className="location-map">
    {key && <Script id="naver-location-map" src={`https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${encodeURIComponent(key)}&submodules=geocoder`} onReady={() => setSdkReady(true)} onError={() => setFailed(true)} />}
    <div ref={container} className="location-map-canvas" role="region" aria-label={`${STORE_NAME} 위치 지도`} />
    {!loaded && <div className="location-map-placeholder"><MapPin size={30} /><strong>{STORE_NAME}</strong><p>{STORE_ADDRESS}</p>{key && !failed && <span role="status">지도를 불러오는 중입니다.</span>}<a href={NAVER_MAP_URL} target="_blank" rel="noopener noreferrer">네이버 지도에서 위치 보기 ↗</a></div>}
  </div>;
}
