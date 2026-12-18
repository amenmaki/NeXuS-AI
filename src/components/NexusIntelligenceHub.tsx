import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  InfoWindow,
  useMap,
  useMapsLibrary,
  useApiLoadingStatus,
  APILoadingStatus
} from '@vis.gl/react-google-maps';
import {
  MapPin,
  Navigation,
  Search,
  Sparkles,
  Loader2,
  AlertCircle,
  ExternalLink,
  Compass,
  BookOpen,
  Cpu,
  Layers,
  Upload,
  X,
  Plus,
  CheckCircle2,
  Clock,
  LocateFixed,
  Route as RouteIcon,
  Star,
  Globe
} from 'lucide-react';
import { MarkdownMessage } from './MarkdownMessage';

type HubSection = 'maps' | 'research' | 'embeddings';
type TravelModeStr = 'DRIVING' | 'WALKING' | 'BICYCLING' | 'TRANSIT';

interface LatLngLiteral {
  lat: number;
  lng: number;
}

interface GooglePolyline {
  setOptions: (opts: Record<string, unknown>) => void;
  setMap: (m: unknown) => void;
  getMap: () => unknown;
}

interface DiscoveredPlace {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  rating?: number;
  userRatingCount?: number;
}

interface MapsGroundingResult {
  text: string;
  places: Array<{ name?: string; url: string; reviewSnippets?: unknown[] }>;
  model: string;
}

interface RouteSummaryDetails {
  distanceMeters: number;
  durationMillis: number;
}

function serializeRouteEndpoint(value: string | LatLngLiteral): string {
  if (typeof value === 'string') return value.trim();
  if (value && typeof value.lat === 'number' && typeof value.lng === 'number') {
    return `${value.lat},${value.lng}`;
  }
  return '';
}

function checkQuotaErrorAndNotify(err: unknown): boolean {
  const msg = String((err as any)?.message || err || '');
  if (/OVER_QUERY_LIMIT|QuotaExceeded|OverQuotaMapError|RESOURCE_EXHAUSTED|429/i.test(msg)) {
    window.dispatchEvent(new Event('gmp-quota-exceeded'));
    return true;
  }
  return false;
}

function formatDurationMs(ms: number): string {
  const totalMins = Math.max(1, Math.round(ms / 60000));
  if (totalMins < 60) return `${totalMins} min`;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return `${hrs}h ${mins}m`;
}

// ============================================================================
// GOOGLE MAPS INNER CONTROLLER (Runs inside <APIProvider>)
// ============================================================================
const MapsInteractiveWorkspace: React.FC<{
  onSetLocationForAi?: (coords: { lat: number; lng: number }) => void;
}> = ({ onSetLocationForAi }) => {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');
  const apiStatus = useApiLoadingStatus();

  const [center, setCenter] = useState<LatLngLiteral>({ lat: 37.7749, lng: -122.4194 });
  const [zoom, setZoom] = useState<number>(12);
  const [places, setPlaces] = useState<DiscoveredPlace[]>([
    {
      id: 'default_sf',
      name: 'San Francisco Ferry Building',
      address: '1 Ferry Building, San Francisco, CA',
      lat: 37.7955,
      lng: -122.3937,
      rating: 4.7,
    },
  ]);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>('default_sf');
  const [textQuery, setTextQuery] = useState('');
  const [isSearchingPlaces, setIsSearchingPlaces] = useState(false);
  const [placesError, setPlacesError] = useState<string | null>(null);

  const [routeOrigin, setRouteOrigin] = useState('San Francisco Ferry Building, CA');
  const [routeDestination, setRouteDestination] = useState('Golden Gate Bridge, San Francisco, CA');
  const [travelMode, setTravelMode] = useState<TravelModeStr>('DRIVING');
  const [routeActive, setRouteActive] = useState(false);
  const [routeDetails, setRouteDetails] = useState<RouteSummaryDetails | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  const autocompleteHostRef = useRef<HTMLDivElement | null>(null);
  const polylinesRef = useRef<GooglePolyline[]>([]);
  const lastRouteKeyRef = useRef<string | null>(null);
  const inFlightRouteRef = useRef<{ key: string; promise: Promise<any> } | null>(null);

  useEffect(() => {
    if (apiStatus === APILoadingStatus.AUTH_FAILURE || apiStatus === APILoadingStatus.FAILED) {
      window.dispatchEvent(new Event('gmp-quota-exceeded'));
    }
  }, [apiStatus]);

  // Imperatively mount PlaceAutocompleteElement Web Component
  useEffect(() => {
    const host = autocompleteHostRef.current;
    if (!host || !placesLib) return;

    const AutoEl = (placesLib as any).PlaceAutocompleteElement;
    if (!AutoEl) return;

    host.innerHTML = '';
    const widget = new AutoEl() as HTMLElement;
    widget.style.width = '100%';
    widget.setAttribute('placeholder', 'Autocomplete any address or landmark...');

    const onSelect = async (ev: Event) => {
      try {
        const prediction = (ev as any).placePrediction;
        if (!prediction || typeof prediction.toPlace !== 'function') return;
        const place = prediction.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location', 'rating', 'userRatingCount'],
        });
        if (!place.location) return;
        const lat = typeof place.location.lat === 'function' ? place.location.lat() : place.location.lat;
        const lng = typeof place.location.lng === 'function' ? place.location.lng() : place.location.lng;
        const item: DiscoveredPlace = {
          id: place.id || `ac_${Date.now()}`,
          name: place.displayName || 'Selected Place',
          address: place.formattedAddress || '',
          lat,
          lng,
          rating: typeof place.rating === 'number' ? place.rating : undefined,
          userRatingCount: typeof place.userRatingCount === 'number' ? place.userRatingCount : undefined,
        };
        setPlaces(prev => [item, ...prev.filter(p => p.id !== item.id).slice(0, 7)]);
        setSelectedPlaceId(item.id);
        setCenter({ lat, lng });
        setZoom(14);
        map?.panTo({ lat, lng });
        onSetLocationForAi?.({ lat, lng });
      } catch (err) {
        checkQuotaErrorAndNotify(err);
      }
    };

    widget.addEventListener('gmp-select', onSelect);
    host.appendChild(widget);

    return () => {
      widget.removeEventListener('gmp-select', onSelect);
      host.innerHTML = '';
    };
  }, [placesLib, map, onSetLocationForAi]);

  const handleSearchByText = async (customQuery?: string) => {
    const q = (customQuery ?? textQuery).trim();
    if (!q || !placesLib) return;
    setIsSearchingPlaces(true);
    setPlacesError(null);

    try {
      const PlaceCls = (placesLib as any).Place;
      const { places: found } = await PlaceCls.searchByText({
        textQuery: q,
        fields: ['id', 'displayName', 'formattedAddress', 'location', 'rating', 'userRatingCount'],
        locationBias: { center, radius: 15000 },
        maxResultCount: 8,
      });

      const normalized: DiscoveredPlace[] = (found || [])
        .filter((p: any) => p.location)
        .map((p: any, idx: number) => ({
          id: p.id || `place_${idx}_${Date.now()}`,
          name: p.displayName || 'Place',
          address: p.formattedAddress || '',
          lat: typeof p.location.lat === 'function' ? p.location.lat() : p.location.lat,
          lng: typeof p.location.lng === 'function' ? p.location.lng() : p.location.lng,
          rating: typeof p.rating === 'number' ? p.rating : undefined,
          userRatingCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : undefined,
        }));

      if (normalized.length === 0) {
        setPlacesError('No places matched your search in this area.');
      } else {
        setPlaces(normalized);
        setSelectedPlaceId(normalized[0].id);
        setCenter({ lat: normalized[0].lat, lng: normalized[0].lng });
        setZoom(13);
        map?.panTo({ lat: normalized[0].lat, lng: normalized[0].lng });
      }
    } catch (err: any) {
      checkQuotaErrorAndNotify(err);
      setPlacesError(err?.message || 'Place search failed.');
    } finally {
      setIsSearchingPlaces(false);
    }
  };

  // Routes computation with primitive dependencies + inFlight deduplication + useRef polylines
  const originKey = serializeRouteEndpoint(routeOrigin);
  const destinationKey = serializeRouteEndpoint(routeDestination);

  useEffect(() => {
    if (!routeActive || !originKey || !destinationKey) {
      polylinesRef.current.forEach(p => p.setMap(null));
      polylinesRef.current = [];
      lastRouteKeyRef.current = null;
      return;
    }

    if (!routesLib || !map) return;

    const requestKey = `${originKey}->${destinationKey}:${travelMode}`;
    if (lastRouteKeyRef.current === requestKey) {
      polylinesRef.current.forEach(p => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    let activePromise: Promise<any>;
    if (inFlightRouteRef.current?.key === requestKey) {
      activePromise = inFlightRouteRef.current.promise;
    } else {
      polylinesRef.current.forEach(p => p.setMap(null));
      polylinesRef.current = [];
      lastRouteKeyRef.current = null;

      activePromise = (routesLib as any).Route.computeRoutes({
        origin: originKey,
        destination: destinationKey,
        travelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      });
      inFlightRouteRef.current = { key: requestKey, promise: activePromise };
    }

    setRouteLoading(true);
    setRouteError(null);

    activePromise
      .then(({ routes }: any) => {
        if (cancelled) return;
        if (inFlightRouteRef.current?.key === requestKey) inFlightRouteRef.current = null;
        lastRouteKeyRef.current = requestKey;
        setRouteLoading(false);

        if (!routes || routes.length === 0) {
          setRouteDetails(null);
          setRouteError('No route found between those points.');
          return;
        }

        const primaryRoute = routes[0];
        const createdPolylines = primaryRoute.createPolylines() as GooglePolyline[];
        createdPolylines.forEach((poly: GooglePolyline) => {
          poly.setOptions({ strokeColor: '#06b6d4', strokeWeight: 6, strokeOpacity: 0.9 });
          poly.setMap(map);
        });
        polylinesRef.current = createdPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport);
        }

        setRouteDetails({
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRouteRef.current?.key === requestKey) inFlightRouteRef.current = null;
        lastRouteKeyRef.current = requestKey;
        setRouteLoading(false);
        setRouteDetails(null);
        checkQuotaErrorAndNotify(err);
        setRouteError(err instanceof Error ? err.message : 'Route computation failed.');
      });

    return () => {
      cancelled = true;
    };
  }, [routeActive, routesLib, map, originKey, destinationKey, travelMode]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach(p => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  const selectedPlace = places.find(p => p.id === selectedPlaceId) || null;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Left Controls */}
        <div className="space-y-3 bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1.5">
              Autocomplete Place Picker
            </label>
            <div ref={autocompleteHostRef} className="min-h-[40px]" />
          </div>

          <form
            onSubmit={e => {
              e.preventDefault();
              void handleSearchByText();
            }}
            className="space-y-2"
          >
            <label className="block text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
              Search Places Near Map Center
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={textQuery}
                onChange={e => setTextQuery(e.target.value)}
                placeholder="e.g. Specialty coffee, EV fast charger"
                className="flex-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={isSearchingPlaces || !placesLib}
                className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                {isSearchingPlaces ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                <span>Go</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['Coffee Roasters', 'EV Chargers', 'Museums', 'Parks'].map(preset => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setTextQuery(preset);
                    void handleSearchByText(preset);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:border-cyan-400 cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
          </form>

          {placesError && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-600 dark:text-rose-300">
              {placesError}
            </div>
          )}

          {/* Directions Calculator */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-[11px] font-bold uppercase text-cyan-600 dark:text-cyan-400 flex items-center gap-1.5">
              <RouteIcon className="w-3.5 h-3.5" />
              <span>Routes Calculator</span>
            </div>
            <input
              type="text"
              value={routeOrigin}
              onChange={e => {
                setRouteOrigin(e.target.value);
                setRouteActive(false);
              }}
              placeholder="Origin address or place"
              className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={routeDestination}
              onChange={e => {
                setRouteDestination(e.target.value);
                setRouteActive(false);
              }}
              placeholder="Destination address or place"
              className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white"
            />
            <div className="grid grid-cols-4 gap-1">
              {(['DRIVING', 'WALKING', 'BICYCLING', 'TRANSIT'] as TravelModeStr[]).map(tm => (
                <button
                  key={tm}
                  type="button"
                  onClick={() => setTravelMode(tm)}
                  className={`py-1.5 rounded-lg text-[10px] font-bold cursor-pointer border ${
                    travelMode === tm
                      ? 'bg-indigo-600 text-white border-indigo-400'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {tm.slice(0, 5)}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={routeLoading}
                onClick={() => {
                  lastRouteKeyRef.current = null;
                  setRouteActive(true);
                }}
                className="flex-1 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {routeLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Navigation className="w-3.5 h-3.5" />}
                <span>Compute Route</span>
              </button>
              {routeActive && (
                <button
                  type="button"
                  onClick={() => setRouteActive(false)}
                  className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            {routeDetails && (
              <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-xs font-semibold text-cyan-800 dark:text-cyan-200 flex items-center justify-between">
                <span>{(routeDetails.distanceMeters / 1000).toFixed(1)} km</span>
                <span>{formatDurationMs(routeDetails.durationMillis)}</span>
              </div>
            )}
            {routeError && (
              <div className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-600 dark:text-rose-300">
                {routeError}
              </div>
            )}
          </div>
        </div>

        {/* Interactive 2D Google Map Container (explicit height enforced) */}
        <div className="lg:col-span-2 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-lg bg-slate-900">
          <div className="w-full h-[460px] min-h-[380px] relative">
            <GoogleMap
              mapId="DEMO_MAP_ID"
              center={center}
              zoom={zoom}
              onCameraChanged={ev => {
                setCenter(ev.detail.center);
                setZoom(ev.detail.zoom);
              }}
              gestureHandling="greedy"
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              style={{ width: '100%', height: '100%' }}
            >
              {places.map(place => (
                <AdvancedMarker
                  key={place.id}
                  position={{ lat: place.lat, lng: place.lng }}
                  onClick={() => setSelectedPlaceId(place.id)}
                >
                  <Pin
                    background={selectedPlaceId === place.id ? '#06b6d4' : '#4f46e5'}
                    glyphColor="#ffffff"
                    borderColor="#0f172a"
                  />
                </AdvancedMarker>
              ))}

              {selectedPlace && (
                <InfoWindow
                  position={{ lat: selectedPlace.lat, lng: selectedPlace.lng }}
                  onCloseClick={() => setSelectedPlaceId(null)}
                >
                  <div className="p-1 text-slate-900 max-w-[230px] space-y-1">
                    <div className="font-bold text-sm">{selectedPlace.name}</div>
                    {selectedPlace.address && (
                      <div className="text-xs text-slate-600">{selectedPlace.address}</div>
                    )}
                    {typeof selectedPlace.rating === 'number' && (
                      <div className="text-xs font-semibold text-amber-600">
                        Rating: {selectedPlace.rating.toFixed(1)}
                        {selectedPlace.userRatingCount ? ` (${selectedPlace.userRatingCount})` : ''}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setRouteDestination(`${selectedPlace.lat},${selectedPlace.lng}`);
                        setRouteActive(true);
                      }}
                      className="mt-1 px-2.5 py-1 rounded bg-indigo-600 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Route Here
                    </button>
                  </div>
                </InfoWindow>
              )}
            </GoogleMap>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// MAIN NEXUS INTELLIGENCE HUB (Maps + Maps Grounding + Deep Research + Search)
// ============================================================================
export const NexusIntelligenceHub: React.FC = () => {
  const [section, setSection] = useState<HubSection>('maps');
  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

  // AI Maps Grounding State
  const [aiCoords, setAiCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [mapsPrompt, setMapsPrompt] = useState('Best quiet cafes and co-working spots open nearby with great Wi-Fi');
  const [isGroundingMaps, setIsGroundingMaps] = useState(false);
  const [mapsGroundingResult, setMapsGroundingResult] = useState<MapsGroundingResult | null>(null);
  const [mapsGroundingError, setMapsGroundingError] = useState<string | null>(null);

  // Deep Research State
  const [researchPrompt, setResearchPrompt] = useState('');
  const [collaborativePlan, setCollaborativePlan] = useState(false);
  const [toolFilter, setToolFilter] = useState<'all' | 'google_search' | 'url_context' | 'code_execution'>('all');
  const [researchInteractionId, setResearchInteractionId] = useState<string | null>(null);
  const [researchStatus, setResearchStatus] = useState<string>('idle');
  const [researchThoughts, setResearchThoughts] = useState<string[]>([]);
  const [researchTools, setResearchTools] = useState<string[]>([]);
  const [researchReport, setResearchReport] = useState<string>('');
  const [researchCitations, setResearchCitations] = useState<Array<{ url: string; title?: string }>>([]);
  const [researchImages, setResearchImages] = useState<Array<{ dataUrl: string; mimeType: string }>>([]);
  const [researchError, setResearchError] = useState<string | null>(null);
  const [planRefinement, setPlanRefinement] = useState('');

  // Smart Search & Match (gemini-embedding-2) State
  const [embedQueryText, setEmbedQueryText] = useState('');
  const [embedFile, setEmbedFile] = useState<{ base64: string; mimeType: string; name: string } | null>(null);
  const [customCorpusItems, setCustomCorpusItems] = useState<Array<{ id: string; title: string; category: string; text: string }>>([
    {
      id: 'item_hand_hud',
      title: 'NeXuLa Hand Gesture Control System',
      category: 'Workspace Feature',
      text: 'Control all NeXuS tabs, sliders, buttons, and floating chat bubbles in space using MediaPipe OpenCV webcam landmarks and pinch gestures.',
    },
    {
      id: 'item_music_lyria',
      title: 'Lyria 4 & 3.5 AI Music Composition',
      category: 'Media Studio',
      text: 'Compose full studio tracks with lyrics, lossless WAV output, image-to-music, instrumental reference tracks, and multi-turn stem editing.',
    },
    {
      id: 'item_maps_grounding',
      title: 'Google Maps Grounding & Live Routes',
      category: 'Explorer Hub',
      text: 'Interactive 2D maps, autocomplete search, driving/walking/transit turn-by-turn routes, and real-world place review snippets.',
    },
    {
      id: 'item_transcribe',
      title: 'Real-Time Live & File Speech Transcription',
      category: 'Audio Intelligence',
      text: 'WebSocket 16kHz PCM microphone streaming captions with gemini-3.5-transcribe-live plus uploaded audio transcription.',
    },
  ]);
  const [newItemTitle, setNewItemTitle] = useState('');
  const [newItemText, setNewItemText] = useState('');
  const [isSearchingEmbed, setIsSearchingEmbed] = useState(false);
  const [embedMatches, setEmbedMatches] = useState<Array<{ id: string; title: string; category: string; snippet: string; score: number; percent: number }>>([]);
  const [embedError, setEmbedError] = useState<string | null>(null);
  const embedFileRef = useRef<HTMLInputElement | null>(null);

  // Explicit user consent before accessing browser Geolocation
  const requestBrowserLocation = () => {
    if (!navigator.geolocation) {
      setMapsGroundingError('Browser geolocation is unavailable.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      pos => {
        setAiCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setMapsGroundingError(null);
      },
      err => {
        setMapsGroundingError(err.message || 'Location permission declined.');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const runMapsGrounding = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!mapsPrompt.trim()) return;
    setIsGroundingMaps(true);
    setMapsGroundingError(null);
    try {
      const res = await fetch('/api/maps-grounded', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: mapsPrompt.trim(),
          ...(aiCoords ? { latitude: aiCoords.lat, longitude: aiCoords.lng } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Maps grounding failed.');
      setMapsGroundingResult(data);
    } catch (err: any) {
      setMapsGroundingError(err?.message || 'Could not query Google Maps grounding.');
    } finally {
      setIsGroundingMaps(false);
    }
  };

  // Start / Refine / Execute Deep Research
  const launchResearch = async (mode: 'direct' | 'plan' | 'refine' | 'execute', customPrompt?: string) => {
    const promptVal = (customPrompt ?? researchPrompt).trim();
    if (!promptVal) {
      setResearchError('Enter a research question or topic first.');
      return;
    }
    setResearchError(null);
    setResearchStatus('starting');
    if (mode === 'direct' || mode === 'plan') {
      setResearchThoughts([]);
      setResearchTools([]);
      setResearchReport('');
      setResearchCitations([]);
      setResearchImages([]);
    }

    try {
      const res = await fetch('/api/research/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: promptVal,
          collaborativePlanning: collaborativePlan,
          mode,
          previousInteractionId:
            mode === 'refine' || mode === 'execute' ? researchInteractionId : undefined,
          toolFilter,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to launch Deep Research.');
      setResearchInteractionId(data.interactionId);
      setResearchStatus(data.status || 'in_progress');
    } catch (err: any) {
      setResearchStatus('failed');
      setResearchError(err?.message || 'Could not start Deep Research agent.');
    }
  };

  // Poll Deep Research progress every 5 seconds while running
  useEffect(() => {
    if (!researchInteractionId) return;
    if (
      researchStatus === 'completed' ||
      researchStatus === 'failed' ||
      researchStatus === 'cancelled' ||
      researchStatus === 'requires_action'
    ) {
      return;
    }

    let cancelled = false;
    const pollOnce = async () => {
      try {
        const res = await fetch(`/api/research/${encodeURIComponent(researchInteractionId)}`);
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setResearchError(data.error || 'Error polling Deep Research.');
          setResearchStatus('failed');
          return;
        }
        setResearchStatus(data.status || 'in_progress');
        if (Array.isArray(data.thoughts)) setResearchThoughts(data.thoughts);
        if (Array.isArray(data.toolEvents)) setResearchTools(data.toolEvents);
        if (typeof data.reportText === 'string' && data.reportText) setResearchReport(data.reportText);
        if (Array.isArray(data.citations)) setResearchCitations(data.citations);
        if (Array.isArray(data.images)) setResearchImages(data.images);
        if (data.error) setResearchError(data.error);
      } catch (err: any) {
        if (!cancelled) {
          setResearchError(err?.message || 'Connection error polling Deep Research.');
          setResearchStatus('failed');
        }
      }
    };

    const timer = window.setInterval(pollOnce, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [researchInteractionId, researchStatus]);

  const handleEmbedFileUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const comma = dataUrl.indexOf(',');
      const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : '';
      setEmbedFile({
        base64: b64,
        mimeType: file.type || 'image/png',
        name: file.name,
      });
    };
    reader.readAsDataURL(file);
  };

  const runSmartEmbeddingSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!embedQueryText.trim() && !embedFile) {
      setEmbedError('Enter a search query, or upload an image or audio file to match.');
      return;
    }

    setIsSearchingEmbed(true);
    setEmbedError(null);
    try {
      // Combine Workspace items + saved Omni Lab chat sessions if present
      const itemsToSearch = [...customCorpusItems];
      try {
        const rawSessions = localStorage.getItem('nexus_sessions');
        if (rawSessions) {
          const parsed = JSON.parse(rawSessions);
          if (Array.isArray(parsed)) {
            for (const sess of parsed.slice(0, 8)) {
              const snippet = Array.isArray(sess.messages)
                ? sess.messages.map((m: any) => m.text).join(' ').slice(0, 500)
                : '';
              if (snippet.trim()) {
                itemsToSearch.push({
                  id: `chat_${sess.id}`,
                  title: sess.title || 'Omni Lab Session',
                  category: 'Saved Chat',
                  text: snippet,
                });
              }
            }
          }
        }
      } catch {
        // ignore localStorage read issues
      }

      const res = await fetch('/api/embeddings/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: {
            text: embedQueryText.trim() || undefined,
            base64: embedFile?.base64,
            mimeType: embedFile?.mimeType,
          },
          items: itemsToSearch,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Smart Search failed.');
      setEmbedMatches(data.matches || []);
    } catch (err: any) {
      setEmbedError(err?.message || 'Could not run semantic similarity search.');
    } finally {
      setIsSearchingEmbed(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-Navigation Header */}
      <div className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-3 shadow-xl flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Compass className="w-5 h-5 text-cyan-500" />
            <span>NeXuS Explorer &amp; Research Intelligence</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Interactive Google Maps &amp; Places, AI Maps Grounding, Autonomous Deep Research, and Multimodal Semantic Match.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-slate-100 dark:bg-slate-950 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSection('maps')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all whitespace-nowrap ${
              section === 'maps'
                ? 'bg-gradient-to-r from-cyan-600 to-indigo-600 text-white shadow'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>Google Maps &amp; AI</span>
          </button>
          <button
            type="button"
            onClick={() => setSection('research')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all whitespace-nowrap ${
              section === 'research'
                ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Deep Research</span>
          </button>
          <button
            type="button"
            onClick={() => setSection('embeddings')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all whitespace-nowrap ${
              section === 'embeddings'
                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Smart Search &amp; Match</span>
          </button>
        </div>
      </div>

      {/* =================================================================== */}
      {/* 1. GOOGLE MAPS INTERACTIVE + GOOGLE MAPS DATA AI GROUNDING          */}
      {/* =================================================================== */}
      {section === 'maps' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Globe className="w-4 h-4 text-cyan-500" />
                <span>Interactive Google Maps, Places &amp; Routes</span>
              </h2>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Places API New · Routes API · Advanced Markers
              </span>
            </div>

            {mapsApiKey ? (
              <APIProvider apiKey={mapsApiKey}>
                <MapsInteractiveWorkspace onSetLocationForAi={coords => setAiCoords(coords)} />
              </APIProvider>
            ) : (
              <div className="p-6 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-sm text-amber-800 dark:text-amber-200 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">Google Maps API Key Not Loaded in Environment Yet</div>
                  <p className="text-xs mt-1">
                    Restart the server or set <code>VITE_GOOGLE_MAPS_API_KEY</code> in Settings &gt; Secrets to load the live map canvas.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Use Google Maps Data (AI Grounding with Place URLs & Review Snippets) */}
          <div className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-500" />
                  <span>Ask AI Using Real-World Google Maps Data</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Verified places, live ratings, clickable Google Maps links, and review snippets via <code className="font-mono text-emerald-500">gemini-4-hydrogen</code>.
                </p>
              </div>

              <button
                type="button"
                onClick={requestBrowserLocation}
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  aiCoords
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                    : 'bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>
                  {aiCoords
                    ? `GPS Biased (${aiCoords.lat.toFixed(2)}, ${aiCoords.lng.toFixed(2)})`
                    : 'Use My GPS'}
                </span>
              </button>
            </div>

            <form onSubmit={e => void runMapsGrounding(e)} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={mapsPrompt}
                onChange={e => setMapsPrompt(e.target.value)}
                placeholder="Ask for restaurants, itineraries, transit stops, or reviews near your chosen location..."
                className="flex-1 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2.5 text-sm text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={isGroundingMaps}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-cyan-600 hover:brightness-110 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
              >
                {isGroundingMaps ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>Ask Maps AI</span>
              </button>
            </form>

            {mapsGroundingError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-300">
                {mapsGroundingError}
              </div>
            )}

            {mapsGroundingResult && (
              <div className="space-y-4 pt-2">
                <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <MarkdownMessage text={mapsGroundingResult.text} isUser={false} />
                </div>

                {mapsGroundingResult.places.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {mapsGroundingResult.places.map((pl, idx) => (
                      <a
                        key={`${pl.url}_${idx}`}
                        href={pl.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 hover:border-cyan-400 border border-slate-200 dark:border-slate-800 transition-colors flex flex-col gap-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                            <span>{pl.name || 'Google Maps Place'}</span>
                          </span>
                          <ExternalLink className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                        </div>
                        {Array.isArray(pl.reviewSnippets) && pl.reviewSnippets.length > 0 && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-1">
                            <Star className="w-3 h-3 text-amber-400 shrink-0 mt-0.5" />
                            <span className="line-clamp-2">{String((pl.reviewSnippets[0] as any)?.text || pl.reviewSnippets[0])}</span>
                          </div>
                        )}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* 2. AUTONOMOUS DEEP RESEARCH AGENT (deep-research-preview-04-2026)    */}
      {/* =================================================================== */}
      {section === 'research' && (
        <div className="space-y-5">
          <div className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-purple-500" />
                  <span>Autonomous Deep Research Agent</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Multi-step autonomous web planning, search &amp; citations via <code className="font-mono text-purple-500">deep-research-preview-04-2026</code>.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={toolFilter}
                  onChange={e => setToolFilter(e.target.value as any)}
                  className="bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <option value="all">Tools: All Built-in</option>
                  <option value="google_search">Google Search Only</option>
                  <option value="url_context">URL Context Only</option>
                  <option value="code_execution">Code Execution</option>
                </select>

                <label className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={collaborativePlan}
                    onChange={e => setCollaborativePlan(e.target.checked)}
                    className="rounded"
                  />
                  <span>Review Plan First</span>
                </label>
              </div>
            </div>

            <textarea
              value={researchPrompt}
              onChange={e => setResearchPrompt(e.target.value)}
              rows={3}
              placeholder="e.g. Research solid-state battery breakthroughs in 2025-2026 across major automakers, compare energy densities, and summarize supply chain bottlenecks with citations."
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-3 text-sm text-slate-900 dark:text-white"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400">
                <Clock className="w-3.5 h-3.5" />
                <span>Status: <strong className="text-purple-500 uppercase">{researchStatus}</strong></span>
              </div>

              <button
                type="button"
                disabled={researchStatus === 'starting' || researchStatus === 'in_progress'}
                onClick={() => void launchResearch(collaborativePlan ? 'plan' : 'direct')}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:brightness-110 text-white text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {researchStatus === 'starting' || researchStatus === 'in_progress' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Researching Web...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>{collaborativePlan ? 'Draft Research Plan' : 'Start Deep Research'}</span>
                  </>
                )}
              </button>
            </div>

            {researchError && (
              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <span>{researchError}</span>
              </div>
            )}
          </div>

          {/* Collaborative Planning Approval Bar */}
          {researchInteractionId && collaborativePlan && researchStatus === 'completed' && (
            <div className="bg-white dark:bg-[#0f1629] border border-purple-500/40 rounded-2xl p-4 shadow-lg flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <input
                type="text"
                value={planRefinement}
                onChange={e => setPlanRefinement(e.target.value)}
                placeholder="Optional: adjust plan scope or add focus areas..."
                className="flex-1 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs text-slate-900 dark:text-white"
              />
              {planRefinement.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    const msg = planRefinement.trim();
                    setPlanRefinement('');
                    void launchResearch('refine', msg);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer"
                >
                  Refine Plan
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setCollaborativePlan(false);
                  void launchResearch('execute', 'Start full research based on the approved plan.');
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Execute Approved Plan</span>
              </button>
            </div>
          )}

          {/* Live Thought & Search Activity Stream */}
          {(researchThoughts.length > 0 || researchTools.length > 0) && (
            <div className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow space-y-3">
              <div className="text-xs font-extrabold uppercase tracking-wider text-purple-500 flex items-center gap-1.5">
                <Cpu className="w-4 h-4" />
                <span>Agent Investigation Log</span>
              </div>
              <div className="max-h-56 overflow-y-auto space-y-2 text-xs">
                {researchTools.map((ev, i) => (
                  <div key={`tool_${i}`} className="px-3 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-800 dark:text-cyan-200 font-mono">
                    {ev}
                  </div>
                ))}
                {researchThoughts.map((t, i) => (
                  <div key={`thought_${i}`} className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
                    {t}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Research Output Report & Citations */}
          {researchReport && (
            <div className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xl space-y-5">
              <div>
                <MarkdownMessage text={researchReport} isUser={false} />
              </div>

              {researchImages.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  {researchImages.map((img, i) => (
                    <img
                      key={`res_img_${i}`}
                      src={img.dataUrl}
                      alt={`Research figure ${i + 1}`}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 w-full object-contain bg-slate-950"
                    />
                  ))}
                </div>
              )}

              {researchCitations.length > 0 && (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    Verified Citations ({researchCitations.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {researchCitations.map((c, idx) => (
                      <a
                        key={`${c.url}_${idx}`}
                        href={c.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-purple-400 text-xs text-purple-600 dark:text-purple-300 flex items-center justify-between gap-2 truncate"
                      >
                        <span className="truncate">{c.title || c.url}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* 3. SMART SEARCH & MATCH (gemini-embedding-2)                        */}
      {/* =================================================================== */}
      {section === 'embeddings' && (
        <div className="space-y-5">
          <div className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xl space-y-4">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Layers className="w-5 h-5 text-emerald-500" />
                <span>Smart Semantic &amp; Multimodal Search &amp; Match</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Search workspace notes, saved Omni Lab chats, or custom items by meaning using text, image, or audio (<code className="font-mono text-emerald-500">gemini-embedding-2</code>).
              </p>
            </div>

            <form onSubmit={e => void runSmartEmbeddingSearch(e)} className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={embedQueryText}
                  onChange={e => setEmbedQueryText(e.target.value)}
                  placeholder="Describe what you're looking for by concept (e.g. 'control UI without touching screen' or 'make background music')..."
                  className="flex-1 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2.5 text-sm text-slate-900 dark:text-white"
                />

                <input
                  ref={embedFileRef}
                  type="file"
                  accept="image/*,audio/*"
                  onChange={e => handleEmbedFileUpload(e.target.files?.[0])}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => embedFileRef.current?.click()}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Upload className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{embedFile ? embedFile.name.slice(0, 16) : 'Attach Image/Audio'}</span>
                </button>

                <button
                  type="submit"
                  disabled={isSearchingEmbed}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {isSearchingEmbed ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  <span>Find Matches</span>
                </button>
              </div>

              {embedFile && (
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-200">
                  <span>Query attachment: {embedFile.name}</span>
                  <button
                    type="button"
                    onClick={() => setEmbedFile(null)}
                    className="cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </form>

            {/* Quick Add Custom Record to Match Index */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-5 gap-2">
              <input
                type="text"
                value={newItemTitle}
                onChange={e => setNewItemTitle(e.target.value)}
                placeholder="Add custom item title..."
                className="sm:col-span-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={newItemText}
                onChange={e => setNewItemText(e.target.value)}
                placeholder="Item description or snippet to index..."
                className="sm:col-span-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="button"
                disabled={!newItemTitle.trim() || !newItemText.trim()}
                onClick={() => {
                  setCustomCorpusItems(prev => [
                    {
                      id: `custom_${Date.now()}`,
                      title: newItemTitle.trim(),
                      category: 'Custom Note',
                      text: newItemText.trim(),
                    },
                    ...prev,
                  ]);
                  setNewItemTitle('');
                  setNewItemText('');
                }}
                className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Item</span>
              </button>
            </div>

            {embedError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-300">
                {embedError}
              </div>
            )}
          </div>

          {embedMatches.length > 0 && (
            <div className="space-y-3">
              {embedMatches.map((m, idx) => (
                <div
                  key={`${m.id}_${idx}`}
                  className="bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white">{m.title}</span>
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                        {m.category}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{m.snippet}</p>
                  </div>

                  <div className="shrink-0 w-full sm:w-44 space-y-1">
                    <div className="flex items-center justify-between text-xs font-mono font-bold text-emerald-500">
                      <span>Match</span>
                      <span>{m.percent}% ({m.score.toFixed(2)})</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400"
                        style={{ width: `${m.percent}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
