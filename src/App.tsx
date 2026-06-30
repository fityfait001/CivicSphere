import React, { useState, useEffect, useRef } from 'react';
import { 
  MapPin, 
  Camera, 
  Brain, 
  CheckCircle, 
  Shield, 
  AlertCircle, 
  Heart, 
  Award, 
  ArrowUp, 
  Send, 
  MessageSquare, 
  Sun, 
  Moon, 
  LogOut, 
  Bell, 
  ChevronRight, 
  Upload, 
  Clock, 
  Check, 
  X, 
  Users, 
  Search, 
  Filter, 
  Info, 
  ShieldCheck, 
  ExternalLink,
  User,
  PlusCircle,
  Wrench,
  Building,
  Save,
  Globe,
  Navigation
} from 'lucide-react';
import L from 'leaflet';
import { motion } from 'motion/react';
import { IssueReport, UserProfile, Challenge, LeaderboardUser, ChatMessage } from './types';

// Patch default Leaflet icon assets to use Unpkg URLs to prevent broken bundler images
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// Beautiful demo mockup photos
const PRESET_MOCK_PHOTOS = [
  {
    name: 'Pothole_MapleCrossing.jpg',
    url: 'https://images.unsplash.com/photo-1515162305285-0293e4767cc2?auto=format&fit=crop&q=80&w=600',
    description: 'Severe tire-damaging pothole cluster in the middle of active crossing lanes.',
    categoryHint: 'Pothole'
  },
  {
    name: 'Streetlight_Broken_42nd.jpg',
    url: 'https://images.unsplash.com/photo-1509021436665-8f07dbf5bf1d?auto=format&fit=crop&q=80&w=600',
    description: 'Damaged structural light pole with flickering lamp causing dark spots near sidewalk.',
    categoryHint: 'Damaged Streetlight'
  },
  {
    name: 'Waste_Dumping_Park.jpg',
    url: 'https://images.unsplash.com/photo-1611284446314-60a58ac0deb9?auto=format&fit=crop&q=80&w=600',
    description: 'Bulk plastic wastes and household trash dumped unlawfully along public park borders.',
    categoryHint: 'Waste Management'
  }
];

// Simple OpenStreetMap Nominatim reverse-geocoding function
const reverseGeocode = async (lat: number, lng: number): Promise<string> => {
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=16&addressdetails=1`, {
      headers: {
        'Accept-Language': 'en',
        'User-Agent': 'CivicSphere-Community-Problem-Solver'
      }
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.display_name) {
        return data.display_name;
      }
    }
  } catch (err) {
    console.error("Reverse geocoding error:", err);
  }
  return `District ${Math.floor(1 + Math.random() * 10)}, Ward ${Math.floor(1 + Math.random() * 12)}, San Francisco [${lat.toFixed(4)}, ${lng.toFixed(4)}]`;
};

// Standalone Leaflet map component defined outside of App for absolute unmounting and rendering stability
interface LeafletMapContainerProps {
  containerId: string;
  centerCoord: [number, number];
  interactive?: boolean;
  reportsList?: IssueReport[];
  selectedId?: string;
  onPinSelected?: (lat: number, lng: number) => void;
  onAddressSelected?: (address: string) => void;
  showToast?: (message: string, type: 'success' | 'error' | 'info') => void;
}

const LeafletMapContainer = ({ 
  containerId, 
  centerCoord, 
  interactive = false, 
  reportsList = [],
  selectedId = '',
  onPinSelected,
  onAddressSelected,
  showToast
}: LeafletMapContainerProps) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<L.Map | null>(null);
  const markersGroupRef = useRef<L.FeatureGroup | null>(null);

  const handleLocateMe = (e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    
    if (!navigator.geolocation) {
      if (showToast) showToast('Geolocation is not supported by your browser.', 'error');
      return;
    }
    
    if (showToast) showToast('Retrieving your real live location...', 'info');
    
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        const map = mapInstance.current;
        const markersGroup = markersGroupRef.current;
        
        if (map && markersGroup) {
          map.setView([latitude, longitude], 15);
          
          // Clear any prior user live markers
          markersGroup.eachLayer((layer) => {
            if (layer instanceof L.Marker && (layer.options as any).isUserLiveMarker) {
              markersGroup.removeLayer(layer);
            }
          });

          // Create custom pulsing teal live marker matching our aesthetic
          const userLiveMarkerHtml = `
            <div class="relative flex items-center justify-center">
              <div class="absolute w-8 h-8 rounded-full bg-teal-500/30 animate-ping" style="animation-duration: 2s;"></div>
              <div class="w-5 h-5 rounded-full border-2 border-white shadow-xl bg-teal-500 flex items-center justify-center">
                <div class="w-2 h-2 rounded-full bg-white"></div>
              </div>
            </div>
          `;

          const userLiveIcon = L.divIcon({
            className: 'user-live-location-icon',
            html: userLiveMarkerHtml,
            iconSize: [32, 32],
            iconAnchor: [16, 16]
          });

          const userMarker = L.marker([latitude, longitude], { icon: userLiveIcon }).addTo(markersGroup);
          (userMarker.options as any).isUserLiveMarker = true;

          // Also place a selection marker if we are in the scan/report form tab
          if (containerId === 'scan-form-map') {
            markersGroup.eachLayer((layer) => {
              if (layer instanceof L.Marker && (layer.options as any).isSelectionMarker) {
                markersGroup.removeLayer(layer);
              }
            });

            const selectIcon = L.icon({
              iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
              iconSize: [25, 41],
              iconAnchor: [12, 41]
            });
            const selectMarker = L.marker([latitude, longitude], { icon: selectIcon }).addTo(markersGroup);
            (selectMarker.options as any).isSelectionMarker = true;
          }

          if (onPinSelected) onPinSelected(latitude, longitude);
          
          if (onAddressSelected) {
            const addr = await reverseGeocode(latitude, longitude);
            onAddressSelected(addr);
          }

          if (showToast) showToast('Located your real-time coordinates successfully!', 'success');
        }
      },
      (error) => {
        console.error("Live geolocation error:", error);
        if (showToast) {
          showToast(`Geolocation failed: ${error.message}. Please verify device settings and permissions.`, 'error');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  // Primary initialization of Map & Base TileLayer
  useEffect(() => {
    if (!mapContainerRef.current) return;

    // Fully tear down any stale instance of Leaflet on this container element
    const container = mapContainerRef.current;
    if ((container as any)._leaflet_id) {
      try {
        if (mapInstance.current) {
          mapInstance.current.off();
          mapInstance.current.remove();
          mapInstance.current = null;
        }
      } catch (err) {
        console.warn("Soft cleanup map error on init:", err);
      }
      (container as any)._leaflet_id = null;
    }

    try {
      const map = L.map(container, {
        center: centerCoord,
        zoom: interactive ? 13 : 12,
        zoomControl: interactive,
        scrollWheelZoom: interactive,
        attributionControl: false,
        fadeAnimation: false,
        zoomAnimation: false,
        markerZoomAnimation: false
      });

      mapInstance.current = map;

      // Create a stable feature group for managing markers
      const markersGroup = L.featureGroup().addTo(map);
      markersGroupRef.current = markersGroup;

      // Load CartoDB TileLayer - always Voyager (light theme)
      const tileUrl = 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';
      L.tileLayer(tileUrl, {
        maxZoom: 19
      }).addTo(map);

      // Handle Map Click inside Scan Issue Tab to select pin coordinates
      if (interactive && containerId === 'scan-form-map') {
        map.on('click', async (e: L.LeafletMouseEvent) => {
          const { lat, lng } = e.latlng;
          if (onPinSelected) onPinSelected(lat, lng);

          // Simple reverse geocoding update
          const formattedAddress = await reverseGeocode(lat, lng);
          if (onAddressSelected) onAddressSelected(formattedAddress);
          
          // Clear older select indicators
          markersGroup.eachLayer((layer) => {
            if (layer instanceof L.Marker && (layer.options as any).isSelectionMarker) {
              markersGroup.removeLayer(layer);
            }
          });

          // Add a temporary blue marker
          const selectIcon = L.icon({
            iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
            iconSize: [25, 41],
            iconAnchor: [12, 41]
          });
          const selectMarker = L.marker([lat, lng], { icon: selectIcon }).addTo(markersGroup);
          (selectMarker.options as any).isSelectionMarker = true;

          if (showToast) {
            showToast('Updated dispatch pin location coordinates!', 'info');
          }
        });
      }

      // Handle size validation tick to properly size tiles in responsive flex bounds
      setTimeout(() => {
        if (mapInstance.current) {
          try {
            mapInstance.current.invalidateSize();
          } catch (e) {}
        }
      }, 150);

    } catch (err) {
      console.error("Leaflet map initialization crash:", err);
    }

    return () => {
      if (mapInstance.current) {
        try {
          mapInstance.current.closePopup();
          mapInstance.current.off();
          mapInstance.current.remove();
        } catch (err) {
          console.error("Leaflet unmount teardown error:", err);
        }
        mapInstance.current = null;
        markersGroupRef.current = null;
      }
    };
  }, [containerId, interactive]);

  // Handle center changes dynamically without map recreation
  useEffect(() => {
    if (mapInstance.current && centerCoord) {
      try {
        mapInstance.current.setView(centerCoord, mapInstance.current.getZoom(), { animate: false });
      } catch (e) {
        console.warn("Failed to set dynamic center coordinate:", e);
      }
    }
  }, [centerCoord]);

  // Handle reports/markers and selected popup highlights dynamically without map recreation
  useEffect(() => {
    const map = mapInstance.current;
    const markersGroup = markersGroupRef.current;
    if (!map || !markersGroup) return;

    try {
      // Clear standard report/complaint pins, while leaving user location and custom selections intact
      markersGroup.eachLayer((layer) => {
        if (layer instanceof L.Marker && !(layer.options as any).isUserLiveMarker && !(layer.options as any).isSelectionMarker) {
          markersGroup.removeLayer(layer);
        }
      });

      // Render standard report markers
      reportsList.forEach((rep) => {
        let pinColor = '#38bdf8'; // sky
        if (rep.status === 'Reported') pinColor = '#fbbf24'; // amber
        else if (rep.status === 'Verified') pinColor = '#3b82f6'; // blue
        else if (rep.status === 'Scheduled') pinColor = '#a855f7'; // purple
        else if (rep.status === 'In Progress') pinColor = '#6366f1'; // indigo
        else if (rep.status === 'Resolved') pinColor = '#22c55e'; // green

        const markerHtml = `
          <div class="relative flex items-center justify-center">
            <div class="absolute w-6 h-6 rounded-full animate-ping" style="background-color: ${pinColor}; opacity: 0.15; transform: scale(1.5);"></div>
            <div class="w-4.5 h-4.5 rounded-full border border-white shadow-lg relative flex items-center justify-center" style="background-color: ${pinColor};">
              <div class="w-1.5 h-1.5 rounded-full bg-white"></div>
            </div>
          </div>
        `;

        const customIcon = L.divIcon({
          className: 'custom-div-icon',
          html: markerHtml,
          iconSize: [24, 24],
          iconAnchor: [12, 12]
        });

        const marker = L.marker(rep.coordinates, { icon: customIcon }).addTo(markersGroup);

        const popupHtml = `
          <div class="p-4 rounded-xl text-slate-100 max-w-[280px] space-y-2.5">
            <h4 class="text-xs font-black text-white leading-tight">${rep.title}</h4>
            <p class="text-[10px] text-slate-400 leading-relaxed line-clamp-2">${rep.description}</p>
            <div class="flex items-center gap-2">
              <span class="text-[8px] font-extrabold px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/20 text-amber-400 uppercase tracking-wider">
                ${rep.severity}
              </span>
              <span class="text-[8px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700 uppercase tracking-wider">
                ${rep.status === 'Reported' ? 'Submitted' : rep.status}
              </span>
            </div>
            <button 
              onclick="window.viewReportDetails('${rep.id}')"
              class="w-full mt-2 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-lg font-bold text-[10px] uppercase tracking-wider text-center transition-all cursor-pointer shadow-sm border-none block"
            >
              View Details
            </button>
          </div>
        `;

        marker.bindPopup(popupHtml, {
          closeButton: true,
          offset: L.point(0, -6),
          className: 'custom-leaflet-popup-container',
          autoPan: false
        });

        if (interactive) {
          marker.on('mouseover', function () {
            try {
              this.openPopup();
            } catch (e) {}
          });

          marker.on('click', function () {
            try {
              this.openPopup();
            } catch (e) {}
          });
          
          if (selectedId === rep.id) {
            setTimeout(() => {
              try {
                if (mapInstance.current) {
                  marker.openPopup();
                  map.setView(rep.coordinates, 14, { animate: false });
                }
              } catch (e) {}
            }, 50);
          }
        }
      });
    } catch (e) {
      console.warn("Failed dynamic marker synchronizations:", e);
    }
  }, [reportsList, selectedId, interactive]);

  return (
    <div className="w-full h-full relative group">
      <div 
        id={containerId} 
        ref={mapContainerRef} 
        className="w-full h-full min-h-[250px] rounded-xl z-10 overflow-hidden"
      />
      <button
        type="button"
        onClick={handleLocateMe}
        title="Find My Real Live Location"
        className="absolute bottom-4 right-4 z-[400] p-2.5 bg-slate-900/95 border border-slate-700 hover:border-indigo-500 rounded-xl shadow-lg hover:scale-105 active:scale-95 transition-all flex items-center justify-center cursor-pointer text-indigo-400 hover:text-indigo-300"
      >
        <Navigation className="w-4 h-4 transform rotate-45 fill-indigo-500/20" />
      </button>
    </div>
  );
};

export default function App() {
  // Theme state (default dark as requested)
  const [isDarkMode, setIsDarkMode] = useState(true);
  
  // Navigation tabs
  const [currentTab, setCurrentTab] = useState<'home' | 'scan' | 'map' | 'leaderboard' | 'profile' | 'signin' | 'officer'>('home');
  const [isAuthenticated, setIsAuthenticated] = useState(false); // Default to logged out for exact mockup look
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  
  // Auth Form Input States
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authEmail, setAuthEmail] = useState('hero@john.com');
  const [authPassword, setAuthPassword] = useState('password');
  const [authName, setAuthName] = useState('John');
  const [authRole, setAuthRole] = useState<'citizen' | 'officer'>('citizen');
  
  // Datasets
  const [reports, setReports] = useState<IssueReport[]>([]);
  const [challengesState, setChallengesState] = useState<Challenge[]>([]);
  const [leaderboardState, setLeaderboardState] = useState<LeaderboardUser[]>([]);
  const [selectedReport, setSelectedReport] = useState<IssueReport | null>(null);

  // Chatbot floating state
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text: 'Hello! I am your CivicSphere AI Companion. I can help you analyze civic issues, explain how to file reports, track rewards, and assist officers in scheduling repairs. How can I assist you today?',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [isChatTyping, setIsChatTyping] = useState(false);

  // Home Showcase sandbox simulator states
  const [sandboxPhoto, setSandboxPhoto] = useState(PRESET_MOCK_PHOTOS[0]);
  const [sandboxStep, setSandboxStep] = useState(0); // 0: idle, 1: upload, 2: gemini vision, 3: duplicate, 4: result
  const [sandboxResult, setSandboxResult] = useState<any>(null);

  // Scan Issue tab Form states
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadedFileUrl, setUploadedFileUrl] = useState<string>('');
  const [descriptionNotes, setDescriptionNotes] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Pothole');
  const [pinCoordinates, setPinCoordinates] = useState<[number, number]>([37.7749, -122.4194]);
  const [pinAddress, setPinAddress] = useState('San Francisco, CA');
  const [userLiveCoords, setUserLiveCoords] = useState<[number, number] | null>(null);
  const [scanStep, setScanStep] = useState(0); // 0: idle, 1: analyzing, 2: complete
  const [scanResult, setScanResult] = useState<any>(null);
  const [submittingReport, setSubmittingReport] = useState(false);

  // Officer Portal specific editing states
  const [officerStatus, setOfficerStatus] = useState<string>('Reported');
  const [officerSeverity, setOfficerSeverity] = useState<string>('Medium');
  const [officerDept, setOfficerDept] = useState<string>('');
  const [directorySearch, setDirectorySearch] = useState<string>('');
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isAuditModalOpen, setIsAuditModalOpen] = useState<boolean>(false);

  // Comments and Notes State
  const [reportComments, setReportComments] = useState<Record<string, { id: string; author: string; avatar: string; text: string; timestamp: string }[]>>({
    'REP-103': [
      {
        id: 'c1',
        author: 'OfficerDave',
        avatar: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?auto=format&fit=crop&q=80&w=120',
        text: 'SLA verification complete. Sanitation crew has been routed to Civic Park Green.',
        timestamp: '6/26/2026'
      }
    ],
    'REP-101': [
      {
        id: 'c2',
        author: 'CitizenSam',
        avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=120',
        text: 'My tire almost burst because of this deep pothole! Glad it got logged.',
        timestamp: '6/28/2026'
      }
    ]
  });
  const [newCommentText, setNewCommentText] = useState('');
  const [officerNotes, setOfficerNotes] = useState('');

  // Map Filter states
  const [mapSearch, setMapSearch] = useState('');
  const [mapCategory, setMapCategory] = useState('All');
  const [mapStatus, setMapStatus] = useState('All');

  // Full screen map view trigger in Home tab
  const handleFullscreenMap = () => {
    setCurrentTab('map');
  };

  // Toast notifications
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  // API fetches on mount / state changes
  const fetchAllData = async () => {
    try {
      const reportsRes = await fetch('/api/reports');
      const reportsData = await reportsRes.json();
      setReports(reportsData);

      const profileRes = await fetch('/api/profile');
      const profileData = await profileRes.json();
      setUserProfile(profileData.profile);
      setChallengesState(profileData.challenges);

      const leaderboardRes = await fetch('/api/leaderboard');
      const leaderboardData = await leaderboardRes.json();
      setLeaderboardState(leaderboardData);
    } catch (err) {
      console.error('Error fetching data from server:', err);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, [currentTab]);

  // Automatic real live location lookup on app launch
  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const { latitude, longitude } = position.coords;
          setUserLiveCoords([latitude, longitude]);
          setPinCoordinates([latitude, longitude]);
          
          // Reverse-geocode to get a highly accurate human-readable address
          const realAddr = await reverseGeocode(latitude, longitude);
          setPinAddress(realAddr);
          
          showToast('Real-time live location synchronized!', 'success');
        },
        (error) => {
          console.warn("Initial live geolocation skipped or denied:", error.message);
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
      );
    }
  }, []);

  useEffect(() => {
    (window as any).viewReportDetails = (reportId: string) => {
      const found = reports.find(r => r.id === reportId);
      if (found) {
        setSelectedReport(found);
      }
    };
    return () => {
      delete (window as any).viewReportDetails;
    };
  }, [reports]);

  useEffect(() => {
    if (selectedReport) {
      setOfficerStatus(selectedReport.status);
      setOfficerSeverity(selectedReport.severity);
      setOfficerDept(selectedReport.department || 'Department of Public Works');
    }
  }, [selectedReport]);

  // Handle Home Sandbox Simulation Step-by-Step
  const runSandboxSimulation = () => {
    setSandboxStep(1);
    setSandboxResult(null);

    // 01: Uploading Photo
    setTimeout(() => {
      setSandboxStep(2);
      // 02: Gemini Vision Analysis
      setTimeout(() => {
        setSandboxStep(3);
        // 03: Community Duplication Checks
        setTimeout(() => {
          setSandboxStep(4);
          // 04: AI Result Complete
          setSandboxResult({
            category: sandboxPhoto.categoryHint,
            severity: 'High',
            department: sandboxPhoto.categoryHint === 'Pothole' 
              ? 'Bureau of Street Repair & Maintenance' 
              : sandboxPhoto.categoryHint === 'Damaged Streetlight'
                ? 'Department of Transportation (Streetlighting Division)'
                : 'City Environmental Services Department',
            slaHours: 24,
            aiReasoning: `Google AI assessment: Confirmed active ${sandboxPhoto.categoryHint.toLowerCase()} hazard. Road safety index decreased by 35%. Dispatch ticket auto-created.`,
            duplicateStatus: 'No duplicates within 500m.'
          });
          showToast('AI analysis simulation completed!', 'success');
        }, 1000);
      }, 1000);
    }, 800);
  };

  // Preset upload clicker for Scan tab
  const selectPresetForScan = (preset: typeof PRESET_MOCK_PHOTOS[0]) => {
    setUploadedFileUrl(preset.url);
    setDescriptionNotes(preset.description);
    setSelectedCategory(preset.categoryHint);
    showToast(`Loaded mockup template: ${preset.name}`, 'info');
  };

  // File Input handler
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setUploadedFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setUploadedFileUrl(reader.result as string);
      };
      reader.readAsDataURL(file);
      showToast(`Selected file: ${file.name}`, 'success');
    }
  };

  // Execute actual AI analysis via server
  const triggerScanAnalysis = async () => {
    if (!uploadedFileUrl) {
      showToast('Please upload or select an issue photo first.', 'error');
      return;
    }
    setScanStep(1);
    setScanResult(null);

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: uploadedFileUrl.startsWith('data:') ? uploadedFileUrl : undefined,
          description: descriptionNotes,
          categoryHint: selectedCategory
        })
      });
      const data = await response.json();
      setScanResult(data);
      setSelectedCategory(data.category);
      setScanStep(2);
      showToast('Gemini Agent Engine analysis completed!', 'success');
    } catch (err) {
      console.error(err);
      setScanStep(0);
      showToast('Failed to complete AI analysis. Check network or try again.', 'error');
    }
  };

  // Submit Final Report
  const handleSubmitReport = async () => {
    if (!scanResult) return;
    setSubmittingReport(true);

    try {
      const response = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `Reported ${scanResult.category}`,
          description: descriptionNotes || `Hyperlocal verified ${scanResult.category.toLowerCase()} concern.`,
          category: scanResult.category,
          severity: scanResult.severity,
          coordinates: pinCoordinates,
          locationName: pinAddress,
          imageUrl: uploadedFileUrl,
          department: scanResult.department,
          slaHours: scanResult.slaHours,
          aiReasoning: scanResult.aiReasoning
        })
      });

      if (response.ok) {
        showToast('Civic report successfully dispatched to municipal crew! +50 Hero Points!', 'success');
        // Reset states
        setUploadedFile(null);
        setUploadedFileUrl('');
        setDescriptionNotes('');
        setScanResult(null);
        setScanStep(0);
        
        // Refresh and navigate
        await fetchAllData();
        setCurrentTab('home');
      } else {
        showToast('Error submitting report.', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Network error while reporting.', 'error');
    } finally {
      setSubmittingReport(false);
    }
  };

  // Upvote / Support Issue Report
  const handleVoteReport = async (reportId: string, event: React.MouseEvent) => {
    event.stopPropagation();
    try {
      const response = await fetch(`/api/reports/${reportId}/vote`, {
        method: 'POST'
      });
      if (response.ok) {
        const updated = await response.json();
        setReports(reports.map(r => r.id === reportId ? updated : r));
        if (selectedReport && selectedReport.id === reportId) {
          setSelectedReport(updated);
        }
        showToast(updated.userVoted ? 'Supported issue! +10 Points rewarded.' : 'Removed support for this issue.', 'info');
        fetchAllData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Chat Send Handler
  const handleSendChat = async (presetText?: string) => {
    const textToSend = presetText || chatInput;
    if (!textToSend.trim()) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: textToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setChatMessages(prev => [...prev, userMsg]);
    if (!presetText) setChatInput('');
    setIsChatTyping(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: textToSend,
          history: chatMessages.slice(-6) // Send recent history
        })
      });
      const data = await response.json();
      
      const botMsg: ChatMessage = {
        id: `bot-${Date.now()}`,
        sender: 'bot',
        text: data.reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setChatMessages(prev => [...prev, botMsg]);
    } catch (err) {
      console.error(err);
      // Fallback response in case of API issue
      setTimeout(() => {
        setChatMessages(prev => [...prev, {
          id: `bot-err-${Date.now()}`,
          sender: 'bot',
          text: 'I apologize, I lost connection with the CivicSphere core server. Let me know if I can answer anything else regarding local reports or badges!',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }]);
      }, 800);
    } finally {
      setIsChatTyping(false);
    }
  };

  // Quick helper to get status colors
  const getStatusStyle = (status: string) => {
    switch (status) {
      case 'Reported':
        return 'bg-amber-500/10 text-amber-500 border border-amber-500/20';
      case 'Analyzing':
        return 'bg-violet-500/10 text-violet-500 border border-violet-500/20';
      case 'Verified':
        return 'bg-blue-500/10 text-blue-500 border border-blue-500/20';
      case 'Scheduled':
        return 'bg-purple-500/10 text-purple-500 border border-purple-500/20';
      case 'In Progress':
        return 'bg-indigo-500/10 text-indigo-500 border border-indigo-500/20';
      case 'Resolved':
        return 'bg-green-500/10 text-green-500 border border-green-500/20';
      default:
        return 'bg-slate-500/10 text-slate-500';
    }
  };

  // Get severity colors
  const getSeverityStyle = (sev: string) => {
    switch (sev) {
      case 'Critical':
        return 'text-rose-500 font-bold';
      case 'High':
        return 'text-orange-500 font-semibold';
      case 'Medium':
        return 'text-amber-500';
      default:
        return 'text-emerald-500';
    }
  };

  // Sign In / Logout handlers
  const handleAuthSubmitAction = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    try {
      if (authMode === 'signin') {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: authEmail, password: authPassword })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setIsAuthenticated(true);
          setUserProfile(data.user);
          showToast(`Signed in successfully as ${data.user.name}!`, 'success');
          if (data.user.role === 'officer') {
            setCurrentTab('officer');
          } else {
            setCurrentTab('home');
          }
          await fetchAllData();
        } else {
          showToast(data.error || 'Authentication failed.', 'error');
        }
      } else {
        // Sign Up
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: authName, email: authEmail, password: authPassword, role: authRole })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setIsAuthenticated(true);
          setUserProfile(data.user);
          showToast(`Account created successfully! Welcome, ${data.user.name}!`, 'success');
          if (data.user.role === 'officer') {
            setCurrentTab('officer');
          } else {
            setCurrentTab('home');
          }
          await fetchAllData();
        } else {
          showToast(data.error || 'Registration failed.', 'error');
        }
      }
    } catch (err) {
      console.error(err);
      showToast('Authentication service error.', 'error');
    }
  };

  const handleQuickLogin = async (email: string, pass: string) => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: pass })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setIsAuthenticated(true);
        setUserProfile(data.user);
        showToast(`Signed in as ${data.user.name} successfully!`, 'success');
        if (data.user.role === 'officer') {
          setCurrentTab('officer');
        } else {
          setCurrentTab('home');
        }
        await fetchAllData();
      } else {
        showToast(data.error || 'Quick login failed.', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Quick login error.', 'error');
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      setIsAuthenticated(false);
      setUserProfile(null);
      setCurrentTab('signin');
      showToast('Logged out successfully.', 'info');
    } catch (err) {
      console.error(err);
      showToast('Logout error.', 'error');
    }
  };

  // Officer Portal action to dispatch and update report details
  const [isUpdatingReport, setIsUpdatingReport] = useState(false);
  const handleUpdateReportOfficer = async (reportId: string) => {
    setIsUpdatingReport(true);
    try {
      const res = await fetch(`/api/reports/${reportId}/update`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: officerStatus,
          severity: officerSeverity,
          department: officerDept
        })
      });
      const data = res.ok ? await res.json() : null;
      if (data && data.success) {
        showToast(`Dispatched & Updated report ${reportId} successfully!`, 'success');
        if (selectedReport && selectedReport.id === reportId) {
          setSelectedReport(data.report);
        }
        await fetchAllData();
      } else {
        showToast('Failed to update report on server.', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Network error updating report.', 'error');
    } finally {
      setIsUpdatingReport(false);
    }
  };

  // Post comment handler
  const handlePostComment = () => {
    if (!selectedReport || !newCommentText.trim()) return;
    
    const authorName = userProfile?.name || 'CitizenSam';
    const authorAvatar = userProfile?.avatar || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=120';
    
    const newComment = {
      id: `c-${Date.now()}`,
      author: authorName,
      avatar: authorAvatar,
      text: newCommentText,
      timestamp: new Date().toLocaleDateString([], { month: '2-digit', day: '2-digit', year: 'numeric' })
    };
    
    setReportComments(prev => ({
      ...prev,
      [selectedReport.id]: [...(prev[selectedReport.id] || []), newComment]
    }));
    
    setNewCommentText('');
    showToast('Comment submitted successfully!', 'success');
  };

  // Instant Status update from details view
  const handleInstantStatusUpdate = async (newStatus: string) => {
    if (!selectedReport) return;
    try {
      const res = await fetch(`/api/reports/${selectedReport.id}/update`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: newStatus,
          severity: selectedReport.severity,
          department: selectedReport.department || 'Department of Public Works'
        })
      });
      const data = res.ok ? await res.json() : null;
      if (data && data.success) {
        showToast(`Status updated to ${newStatus} successfully!`, 'success');
        setSelectedReport(data.report);
        await fetchAllData();
      } else {
        showToast('Failed to update status on server.', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Network error updating status.', 'error');
    }
  };

  // Save notes from details view
  const handleSaveNotes = () => {
    if (!selectedReport) return;
    if (!officerNotes.trim()) return;
    
    const newComment = {
      id: `c-note-${Date.now()}`,
      author: userProfile?.name || 'Officer Jane',
      avatar: userProfile?.avatar || 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&q=80&w=120',
      text: `[Officer Update] ${officerNotes}`,
      timestamp: new Date().toLocaleDateString([], { month: '2-digit', day: '2-digit', year: 'numeric' })
    };
    
    setReportComments(prev => ({
      ...prev,
      [selectedReport.id]: [...(prev[selectedReport.id] || []), newComment]
    }));
    
    setOfficerNotes('');
    showToast('Officer notes saved and logged!', 'success');
  };

  // Render stats counters
  const totalReports = reports.length;
  const resolvedCount = reports.filter(r => r.status === 'Resolved').length;
  const inProgressCount = reports.filter(r => r.status === 'In Progress' || r.status === 'Scheduled').length;

  return (
    <div className={`min-h-screen transition-all duration-500 font-sans relative overflow-x-hidden ${isDarkMode ? 'bg-[#030303] text-slate-100' : 'bg-slate-50 text-slate-800'}`}>
      
      {/* Dynamic Background Glows for Dark Mode */}
      {isDarkMode && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden z-0">
          <div className="absolute top-[-250px] left-[15%] w-[800px] h-[600px] rounded-full bg-[#1e1b4b]/20 blur-[130px]" />
          <div className="absolute top-[-200px] right-[10%] w-[600px] h-[500px] rounded-full bg-[#311042]/15 blur-[120px]" />
          <div className="absolute top-[40%] left-[25%] w-[700px] h-[500px] rounded-full bg-[#030712]/40 blur-[140px]" />
          <div className="absolute bottom-[-100px] right-[5%] w-[800px] h-[600px] rounded-full bg-[#0f172a]/25 blur-[150px]" />
        </div>
      )}
      
      {/* Dynamic Toast Message */}
      {toast && (
        <div className={`fixed top-4 right-4 z-50 flex items-center gap-3 px-4 py-3 rounded-lg border shadow-xl animate-fade-in ${
          toast.type === 'success' 
            ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' 
            : toast.type === 'error'
              ? 'bg-rose-500/10 border-rose-500/20 text-rose-400'
              : 'bg-sky-500/10 border-sky-500/20 text-sky-400'
        }`}>
          {toast.type === 'success' ? <CheckCircle className="w-5 h-5 text-emerald-400" /> : <AlertCircle className="w-5 h-5" />}
          <span className="text-sm font-medium">{toast.message}</span>
        </div>
      )}

      {/* Main Header Card - Bento styled */}
      <header className={`fixed top-4 left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] md:w-[calc(100%-3rem)] max-w-7xl px-4 sm:px-6 py-3 border rounded-2xl flex flex-col md:flex-row items-center justify-between gap-4 z-50 backdrop-blur-md ${
        isDarkMode ? 'bg-[#090a0f]/90 border-[#1c1d24]' : 'bg-white/90 border-slate-200/80 shadow-md'
      }`}>
        <div className="flex items-center gap-3 cursor-pointer" onClick={() => setCurrentTab('home')}>
          <div className="relative group/logo">
            {/* Ambient dynamic glow halo */}
            <div className={`absolute -inset-1 rounded-xl blur-md opacity-70 transition-all duration-500 group-hover/logo:opacity-100 ${
              isDarkMode 
                ? 'bg-gradient-to-r from-indigo-500 via-purple-600 to-pink-500 animate-pulse' 
                : 'bg-gradient-to-r from-teal-400 via-emerald-400 to-teal-600'
            }`} />
            
            {/* Inner primary logo container */}
            <div className={`relative w-10 h-10 rounded-xl flex items-center justify-center shadow-md border overflow-hidden ${
              isDarkMode 
                ? 'bg-black border-[#1c1d24] text-indigo-400' 
                : 'bg-white border-slate-200/80 text-teal-600'
            }`}>
              {/* Spherical grid glow inside */}
              <div className={`absolute inset-0 opacity-20 ${isDarkMode ? 'bg-indigo-500/10' : 'bg-teal-500/10'}`} />
              
              {/* Globe Icon */}
              <Globe className={`w-5 h-5 relative z-10 transition-transform duration-700 group-hover/logo:rotate-[360deg] ${
                isDarkMode ? 'text-indigo-400 drop-shadow-[0_0_8px_rgba(99,102,241,0.5)]' : 'text-teal-600'
              }`} />
              
              {/* Small overlay Badge for "Civic / Pin" */}
              <div className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full flex items-center justify-center border text-[9px] z-20 shadow-sm ${
                isDarkMode 
                  ? 'bg-indigo-600 border-black text-slate-100' 
                  : 'bg-teal-600 border-white text-white'
              }`}>
                <MapPin className="w-2.5 h-2.5 shrink-0" />
              </div>
            </div>
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className={`text-xl font-extrabold tracking-tight ${isDarkMode ? 'text-slate-50' : 'text-slate-900'}`}>Civic</span>
              <span className={`text-xl font-extrabold tracking-tight ${isDarkMode ? 'text-indigo-400' : 'text-teal-600'}`}>Sphere</span>
            </div>
            <p className={`text-[10px] uppercase tracking-wider font-bold ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>REPORT. CONNECT. IMPROVE.</p>
          </div>
        </div>

        {/* Tab Navigation links - Always visible, transparent container */}
        <nav className="flex items-center gap-1 sm:gap-2">
          {[
            { id: 'home', label: 'Home Showcase' },
            { id: 'scan', label: 'Scan Issue' },
            { id: 'map', label: 'Live Map' },
            { id: 'leaderboard', label: 'Leaderboard' },
            ...(isAuthenticated && userProfile?.role === 'officer' ? [{ id: 'officer', label: 'Officer Portal' }] : [])
          ].map((tab) => {
            const isActive = currentTab === tab.id;
            return (
              <button 
                key={tab.id}
                onClick={() => { setCurrentTab(tab.id as any); setSelectedReport(null); }}
                className={`px-4 py-1.5 text-sm font-semibold transition-all duration-200 cursor-pointer ${
                  isActive 
                    ? isDarkMode 
                      ? 'bg-[#0d0e12] text-white border border-slate-800 shadow-md rounded-lg' 
                      : 'bg-[#e6f4f1] text-[#0a9187] border border-[#c4e5e0] shadow-sm rounded-full'
                    : isDarkMode
                      ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-500/5 rounded-lg'
                      : 'text-slate-600 hover:text-[#0a9187] hover:bg-teal-50/50 rounded-full'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Right header controls */}
        <div className="flex items-center gap-3">
          {/* Notifications bell */}
          <button className={`p-2 border transition-colors ${
            isDarkMode 
              ? 'bg-[#0d0e12] border-[#1c1d24] hover:bg-slate-900 text-slate-300 rounded-xl' 
              : 'bg-slate-50 border-slate-200/80 hover:bg-slate-100 text-slate-600 rounded-full shadow-sm'
          }`}>
            <Bell className="w-4.5 h-4.5" />
          </button>

          {/* Theme Toggle (Sun / Moon) */}
          <button 
            onClick={() => setIsDarkMode(!isDarkMode)}
            className={`p-2 border transition-colors ${
              isDarkMode 
                ? 'bg-[#0d0e12] border-[#1c1d24] hover:bg-slate-900 text-amber-400 rounded-xl' 
                : 'bg-slate-50 border-slate-200/80 hover:bg-slate-100 text-[#0a9187] rounded-full shadow-sm'
            }`}
            title="Toggle Light/Dark Theme"
          >
            {isDarkMode ? <Sun className="w-4.5 h-4.5" /> : <Moon className="w-4.5 h-4.5" />}
          </button>

          {/* User profile avatar / Login action */}
          {isAuthenticated ? (
            <div className="flex items-center gap-2">
              <div 
                onClick={() => setCurrentTab('profile')}
                className={`flex items-center gap-2 pl-2 pr-3 py-1.5 border cursor-pointer transition-colors ${
                  isDarkMode 
                    ? 'bg-[#0d0e12] border-[#1c1d24] hover:bg-slate-900 text-slate-200 rounded-xl' 
                    : 'bg-slate-50 border-slate-200/80 hover:bg-teal-50/30 text-slate-800 rounded-full shadow-sm'
                }`}
              >
                <div className="relative">
                  <img 
                    src={userProfile?.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=120'} 
                    alt="User Avatar" 
                    className="w-7 h-7 rounded-full object-cover border border-teal-500/20"
                  />
                  <div className="absolute -bottom-1 -right-1 bg-teal-600 text-white text-[8px] font-extrabold px-1 py-0.5 rounded-full leading-none">
                    L{userProfile?.level || 1}
                  </div>
                </div>
                <div className="text-left hidden sm:block">
                  <p className="text-xs font-bold leading-none">{userProfile?.name || 'John'}</p>
                  <p className="text-[9px] text-slate-400 font-semibold uppercase leading-none mt-1">LVL {userProfile?.level || 1} • {userProfile?.points || 100} PTS</p>
                </div>
              </div>
              
              <button 
                onClick={handleLogout}
                className={`p-2 border hover:bg-rose-500/10 hover:text-rose-400 transition-colors cursor-pointer ${
                  isDarkMode 
                    ? 'bg-[#0d0e12] border-[#1c1d24] text-slate-400 rounded-xl' 
                    : 'bg-slate-50 border-slate-200/80 text-slate-500 rounded-full'
                }`}
                title="Log Out"
              >
                <LogOut className="w-4.5 h-4.5" />
              </button>
            </div>
          ) : (
            <button 
              onClick={() => {
                setAuthMode('signin');
                setCurrentTab('signin');
              }}
              className={`px-4 py-2 text-white font-bold text-sm shadow-md transition-all flex items-center gap-2 cursor-pointer ${
                isDarkMode 
                  ? 'bg-indigo-600 hover:bg-indigo-700 rounded-lg' 
                  : 'bg-[#0a9187] hover:bg-[#087f76] rounded-full shadow-teal-600/10'
              }`}
            >
              <User className="w-4 h-4" />
              Sign In
            </button>
          )}
        </div>
      </header>

      {/* Responsive spacer to offset the fixed header */}
      <div className="h-44 md:h-24" />

      {/* Primary Section Canvas */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 pb-24">
        
        {/* ======================================= */}
        {/* TAB: SIGN IN / WELCOME SCREEN */}
        {/* ======================================= */}
        {currentTab === 'signin' && (
          <motion.div 
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch max-w-4xl mx-auto py-8"
          >
            {/* Left Column: Branding card with Staggered Entrance of features */}
            <motion.div 
              initial={{ opacity: 0, x: -30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: 0.05 }}
              className={`lg:col-span-5 p-6 border rounded-2xl flex flex-col justify-between relative overflow-hidden group/brand ${
                isDarkMode ? 'bg-slate-900/80 border-slate-800' : 'bg-white border-slate-200 shadow-md'
              }`}
            >
              {/* Subtle ambient background glow */}
              <div className="absolute -right-20 -top-20 w-40 h-40 rounded-full bg-indigo-500/10 blur-3xl group-hover/brand:bg-indigo-500/15 transition-all duration-700" />
              <div className="absolute -left-20 -bottom-20 w-40 h-40 rounded-full bg-teal-500/10 blur-3xl group-hover/brand:bg-teal-500/15 transition-all duration-700" />

              <div className="space-y-4 relative z-10">
                <motion.div 
                  whileHover={{ scale: 1.1, rotate: 8 }}
                  whileTap={{ scale: 0.95 }}
                  className={`w-12 h-12 rounded-xl flex items-center justify-center cursor-pointer transition-all ${
                    isDarkMode ? 'bg-indigo-600/25 border border-indigo-500/40 shadow-[0_0_15px_rgba(99,102,241,0.2)]' : 'bg-teal-600/10 border border-teal-500/20 shadow-sm'
                  }`}
                >
                  <Shield className={`w-6 h-6 ${isDarkMode ? 'text-indigo-400' : 'text-teal-600'}`} />
                </motion.div>
                
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.15 }}
                >
                  <h3 className="text-xl font-black tracking-tight">CivicSphere</h3>
                  <p className="text-xs text-indigo-400/80 dark:text-indigo-400 mt-1 uppercase font-bold tracking-widest">Report. Connect. Improve.</p>
                </motion.div>

                <motion.h2 
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.22 }}
                  className="text-2xl font-extrabold leading-tight mt-6"
                >
                  Report Local Problems. <span className={isDarkMode ? 'text-indigo-400' : 'text-teal-600'}>Let AI Handle the Rest.</span>
                </motion.h2>

                <motion.p 
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.28 }}
                  className="text-sm text-slate-400 leading-relaxed"
                >
                  Join a modern AI-first civic platform that resolves street issues, pothole damage, water leaks, and streetlight outages automatically.
                </motion.p>
              </div>

              <div className="space-y-3 mt-8 relative z-10">
                <motion.div 
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.5, delay: 0.35 }}
                  whileHover={{ x: 5, scale: 1.02 }}
                  className={`p-3 rounded-xl border flex items-center gap-3 transition-all ${
                    isDarkMode ? 'bg-slate-950/60 border-slate-800 hover:border-indigo-500/40 hover:bg-slate-950/90' : 'bg-slate-50 border-slate-100 hover:border-teal-500/40 hover:bg-slate-50/90'
                  }`}
                >
                  <Brain className="w-5 h-5 text-indigo-400 animate-pulse" />
                  <div>
                    <h4 className="text-xs font-bold">Gemini 3.5 Flash</h4>
                    <p className="text-[10px] text-slate-400">Classifying city issues with high accuracy</p>
                  </div>
                </motion.div>

                <motion.div 
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.5, delay: 0.42 }}
                  whileHover={{ x: 5, scale: 1.02 }}
                  className={`p-3 rounded-xl border flex items-center gap-3 transition-all ${
                    isDarkMode ? 'bg-slate-950/60 border-slate-800 hover:border-teal-500/40 hover:bg-slate-950/90' : 'bg-slate-50 border-slate-100 hover:border-teal-500/40 hover:bg-slate-50/90'
                  }`}
                >
                  <Clock className="w-5 h-5 text-teal-400" />
                  <div>
                    <h4 className="text-xs font-bold">SLA Optimization</h4>
                    <p className="text-[10px] text-slate-400">Average resolution dispatch under 4 hours</p>
                  </div>
                </motion.div>

                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 0.5 }}
                  transition={{ delay: 0.5 }}
                  className="text-[10px] text-slate-500 pt-4 text-center"
                >
                  Google AI Hackathon • v1.2 Premium Edition
                </motion.div>
              </div>
            </motion.div>

            {/* Right Column: Dynamic Form Container */}
            <motion.div 
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: 0.12 }}
              className={`lg:col-span-7 p-8 border rounded-2xl flex flex-col justify-center relative ${
                isDarkMode ? 'bg-[#090a0f]/95 border-[#1c1d24]' : 'bg-white border-slate-200 shadow-md'
              }`}
            >
              <form onSubmit={handleAuthSubmitAction} className="space-y-6">
                <motion.div
                  key={authMode}
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, ease: "easeOut" }}
                >
                  <h2 className="text-2xl font-black tracking-tight">
                    {authMode === 'signin' ? 'Welcome Back Hero' : 'Create Civic Account'}
                  </h2>
                  <p className="text-sm text-slate-400 mt-1">
                    {authMode === 'signin' 
                      ? 'Sign in to report new issues and earn badges.' 
                      : 'Register your account to join our hyperlocal network.'}
                  </p>
                </motion.div>

                {/* Form Inputs Container - Smooth dynamic height change using layout animation */}
                <motion.div layout className="space-y-4">
                  {authMode === 'signup' && (
                    <motion.div
                      initial={{ opacity: 0, y: 15 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -15 }}
                      transition={{ duration: 0.3 }}
                    >
                      <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Full Name</label>
                      <motion.input 
                        whileFocus={{ scale: 1.01, borderColor: isDarkMode ? "#6366f1" : "#0d9488" }}
                        type="text" 
                        value={authName}
                        onChange={(e) => setAuthName(e.target.value)}
                        required
                        placeholder="John Doe"
                        className={`w-full px-4 py-3 text-sm rounded-xl border outline-none transition-colors duration-200 ${
                          isDarkMode ? 'bg-slate-950/60 border-slate-800 text-slate-300 focus:bg-slate-950' : 'bg-slate-50 border-slate-200 text-slate-800 focus:bg-white focus:shadow-sm'
                        }`}
                      />
                    </motion.div>
                  )}

                  <motion.div layout>
                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Email Address</label>
                    <motion.input 
                      whileFocus={{ scale: 1.01, borderColor: isDarkMode ? "#6366f1" : "#0d9488" }}
                      type="email" 
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      required
                      placeholder="hero@john.com"
                      className={`w-full px-4 py-3 text-sm rounded-xl border outline-none transition-colors duration-200 ${
                        isDarkMode ? 'bg-slate-950/60 border-slate-800 text-slate-300 focus:bg-slate-950' : 'bg-slate-50 border-slate-200 text-slate-800 focus:bg-white focus:shadow-sm'
                      }`}
                    />
                  </motion.div>

                  <motion.div layout>
                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Password</label>
                    <motion.input 
                      whileFocus={{ scale: 1.01, borderColor: isDarkMode ? "#6366f1" : "#0d9488" }}
                      type="password" 
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      required
                      placeholder="••••••••••••"
                      className={`w-full px-4 py-3 text-sm rounded-xl border outline-none transition-colors duration-200 ${
                        isDarkMode ? 'bg-slate-950/60 border-slate-800 text-slate-300 focus:bg-slate-950' : 'bg-slate-50 border-slate-200 text-slate-800 focus:bg-white focus:shadow-sm'
                      }`}
                    />
                  </motion.div>

                  {authMode === 'signup' && (
                    <motion.div
                      initial={{ opacity: 0, y: 15 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -15 }}
                      transition={{ duration: 0.3 }}
                    >
                      <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Account Role</label>
                      <div className="grid grid-cols-2 gap-3 mt-1">
                        <motion.button
                          type="button"
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.98 }}
                          onClick={() => setAuthRole('citizen')}
                          className={`py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                            authRole === 'citizen'
                              ? isDarkMode ? 'bg-indigo-600/25 border-indigo-500 text-indigo-400 shadow-[0_0_15px_rgba(99,102,241,0.15)]' : 'bg-teal-600/10 border-teal-500 text-teal-600'
                              : isDarkMode ? 'bg-slate-950/40 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-500'
                          }`}
                        >
                          Citizen
                        </motion.button>
                        <motion.button
                          type="button"
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.98 }}
                          onClick={() => setAuthRole('officer')}
                          className={`py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                            authRole === 'officer'
                              ? isDarkMode ? 'bg-indigo-600/25 border-indigo-500 text-indigo-400 shadow-[0_0_15px_rgba(99,102,241,0.15)]' : 'bg-teal-600/10 border-teal-500 text-teal-600'
                              : isDarkMode ? 'bg-slate-950/40 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-500'
                          }`}
                        >
                          City Officer
                        </motion.button>
                      </div>
                    </motion.div>
                  )}
                </motion.div>

                {/* Primary Button controls with custom physical push and micro-scales */}
                <div className="grid grid-cols-2 gap-3 pt-4">
                  <motion.button 
                    whileHover={{ scale: 1.03, y: -2, boxShadow: "0 10px 20px -10px rgba(99,102,241,0.4)" }}
                    whileTap={{ scale: 0.97, y: 0 }}
                    type="submit"
                    className={`py-3 rounded-xl font-bold text-sm shadow-md transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                      isDarkMode ? 'bg-indigo-600 hover:bg-indigo-700 text-white' : 'bg-teal-600 hover:bg-teal-700 text-white'
                    }`}
                  >
                    <ShieldCheck className="w-4.5 h-4.5" />
                    {authMode === 'signin' ? 'Sign In' : 'Sign Up'}
                  </motion.button>
                  <motion.button 
                    whileHover={{ scale: 1.03, y: -2 }}
                    whileTap={{ scale: 0.97, y: 0 }}
                    type="button"
                    onClick={() => {
                      setAuthMode(authMode === 'signin' ? 'signup' : 'signin');
                    }}
                    className={`py-3 rounded-xl font-semibold text-sm border hover:bg-slate-500/10 transition-colors cursor-pointer ${
                      isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-300' : 'bg-white border-slate-300 text-slate-700 shadow-sm'
                    }`}
                  >
                    {authMode === 'signin' ? 'Create Account' : 'Have Account?'}
                  </motion.button>
                </div>

                {/* Staggered Quick Access demo shortcuts */}
                {authMode === 'signin' && (
                  <motion.div 
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 }}
                    className="pt-4 border-t border-slate-800/50"
                  >
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Quick Access Demo Accounts</p>
                    <div className="grid grid-cols-2 gap-2">
                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.03, x: 4, borderColor: isDarkMode ? "#6366f1" : "#0d9488" }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => handleQuickLogin('hero@john.com', 'password')}
                        className={`p-2 rounded-lg text-left border flex items-center gap-2 transition-all cursor-pointer text-xs ${
                          isDarkMode ? 'bg-slate-950/40 border-slate-800 hover:bg-indigo-950/25' : 'bg-slate-50 border-slate-200 hover:bg-teal-50/40'
                        }`}
                      >
                        <img src="https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=120" className="w-6 h-6 rounded-full object-cover ring-2 ring-indigo-500/20" />
                        <div>
                          <p className="font-bold leading-tight">John</p>
                          <p className="text-[10px] text-slate-400">Citizen Account</p>
                        </div>
                      </motion.button>

                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.03, x: 4, borderColor: isDarkMode ? "#6366f1" : "#0d9488" }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => handleQuickLogin('officer@civicsphere.com', 'password')}
                        className={`p-2 rounded-lg text-left border flex items-center gap-2 transition-all cursor-pointer text-xs ${
                          isDarkMode ? 'bg-slate-950/40 border-slate-800 hover:bg-indigo-950/25' : 'bg-slate-50 border-slate-200 hover:bg-teal-50/40'
                        }`}
                      >
                        <img src="https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&q=80&w=120" className="w-6 h-6 rounded-full object-cover ring-2 ring-indigo-500/20" />
                        <div>
                          <p className="font-bold leading-tight">Officer Jane</p>
                          <p className="text-[10px] text-slate-400">Officer Portal</p>
                        </div>
                      </motion.button>
                    </div>
                  </motion.div>
                )}
              </form>
            </motion.div>
          </motion.div>
        )}

        {/* ======================================= */}
        {/* TAB: HOME SHOWCASE */}
        {/* ======================================= */}
        {currentTab === 'home' && (
          <div className="space-y-6">
            
            {/* Row 1: Hero Banner & Simulated AI Analyzer Sandbox */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              
              {/* Hero Banner Bento Card */}
              <div className={`lg:col-span-7 p-8 border rounded-2xl flex flex-col justify-between relative overflow-hidden transition-all duration-300 ease-out hover:scale-[1.015] hover:shadow-[0_0_30px_rgba(99,102,241,0.08)] hover:border-indigo-500/30 ${
                isDarkMode 
                  ? 'bg-[#000000] border-[#1c1d24]' 
                  : 'bg-gradient-to-br from-white via-white to-teal-50/20 border-slate-200/80 shadow-md hover:border-teal-500/30 hover:shadow-[0_0_30px_rgba(10,145,135,0.08)]'
              }`}>
                {/* Decorative background glow */}
                <div className={`absolute top-0 right-0 w-64 h-64 rounded-full blur-3xl -z-10 ${isDarkMode ? 'bg-indigo-500/5' : 'bg-teal-500/10'}`} />

                <div className="space-y-6">
                  <h1 className={`text-3xl sm:text-5xl font-black tracking-tight leading-tight max-w-xl ${isDarkMode ? 'text-slate-100' : 'text-slate-900'}`}>
                    Report Local Problems. <br />
                    <span className={isDarkMode ? 'text-[#3b82f6] drop-shadow-[0_0_15px_rgba(59,130,246,0.3)]' : 'text-[#0a9187]'}>
                      Let AI Handle the Rest.
                    </span>
                  </h1>

                  <p className={`text-sm sm:text-base leading-relaxed max-w-xl ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                    Built with Gemini API & Google Cloud. Computer vision classifies categories, checks duplicates, predicts resolution timeline, and auto-dispatches city repair crews instantly.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4 mt-8">
                  <button 
                    onClick={() => setCurrentTab('scan')}
                    className={`px-6 py-3.5 rounded-xl font-bold text-sm shadow-md transition-all flex items-center gap-2 transform active:scale-95 cursor-pointer ${
                      isDarkMode 
                        ? 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-500/10' 
                        : 'bg-[#0a9187] hover:bg-[#087f76] text-white shadow-lg shadow-teal-600/10'
                    }`}
                  >
                    <PlusCircle className="w-4.5 h-4.5" />
                    Scan Street Complaint
                  </button>
                  <button 
                    onClick={() => setCurrentTab('map')}
                    className={`px-6 py-3.5 rounded-xl font-semibold text-sm border transition-all cursor-pointer ${
                      isDarkMode 
                        ? 'bg-[#0d0e12] border-slate-800 text-slate-300 hover:bg-slate-800' 
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 shadow-sm'
                    }`}
                  >
                    Browse Ward Pin Map
                  </button>
                </div>
              </div>

              {/* Simulated AI Analyzer Demo Widget */}
              <div className={`lg:col-span-5 p-6 border rounded-2xl flex flex-col justify-between transition-all duration-300 ease-out hover:scale-[1.015] hover:shadow-[0_0_30px_rgba(99,102,241,0.08)] hover:border-indigo-500/30 ${
                isDarkMode 
                  ? 'bg-[#1d1d1d] border-[#1c1d24]' 
                  : 'bg-white border-slate-200 shadow-md hover:border-teal-500/30 hover:shadow-[0_0_30px_rgba(10,145,135,0.08)]'
              }`}>
                <div className="flex items-center justify-between border-b border-slate-500/10 pb-3 mb-4">
                  <div className="flex items-center gap-2">
                    <Brain className={`w-4.5 h-4.5 ${isDarkMode ? 'text-indigo-400' : 'text-[#0a9187]'}`} />
                    <span className={`text-xs font-bold tracking-wider uppercase ${isDarkMode ? 'text-slate-200' : 'text-slate-800'}`}>Google AI Studio Analyzer</span>
                  </div>
                  <span className={`text-[9px] font-extrabold uppercase px-2 py-0.5 rounded border ${
                    isDarkMode 
                      ? 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20' 
                      : 'bg-teal-50 text-[#0a9187] border-teal-100'
                  }`}>DEMO SANDBOX</span>
                </div>

                {/* Simulated analyzer viewport */}
                <div className={`flex-1 flex flex-col justify-center items-center p-6 border border-dashed rounded-xl relative ${
                  isDarkMode ? 'bg-[#000000] border-[#1c1d24]' : 'bg-slate-50 border-slate-200'
                }`}>
                  {sandboxStep === 0 && (
                    <div className="text-center space-y-4">
                      <div className="relative mx-auto w-28 h-28 rounded-xl overflow-hidden border border-slate-500/15 shadow-lg">
                        <img 
                          src={sandboxPhoto.url} 
                          alt="Preset Preview" 
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div>
                        <p className={`text-xs font-bold ${isDarkMode ? 'text-slate-200' : 'text-slate-800'}`}>{sandboxPhoto.name}</p>
                        <p className="text-[10px] text-slate-400 mt-1">Demo mockup photo selected</p>
                      </div>

                      {/* Dropdown to change mockup photo - Minimalist & sleek styling */}
                      <div className="flex items-center gap-1.5 justify-center">
                        <span className="text-[9px] uppercase font-bold text-slate-500">Preset:</span>
                        <select 
                          className={`text-[10px] font-semibold rounded px-1.5 py-0.5 border outline-none cursor-pointer ${
                            isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-300' : 'bg-white border-slate-200 text-slate-700'
                          }`}
                          value={sandboxPhoto.name}
                          onChange={(e) => {
                            const found = PRESET_MOCK_PHOTOS.find(p => p.name === e.target.value);
                            if (found) setSandboxPhoto(found);
                          }}
                        >
                          {PRESET_MOCK_PHOTOS.map(p => (
                            <option key={p.name} value={p.name}>{p.name.split('_')[0]}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  {/* STEPPER ACTIVE SCAN STATES */}
                  {sandboxStep > 0 && sandboxStep < 4 && (
                    <div className="w-full space-y-4 py-4">
                      <div className="flex items-center justify-center mb-2">
                        <div className={`w-12 h-12 rounded-full border-4 border-indigo-500/20 animate-spin ${isDarkMode ? 'border-t-indigo-400' : 'border-t-teal-600'}`} />
                      </div>
                      <div className="space-y-2 max-w-xs mx-auto">
                        <div className={`flex items-center justify-between text-xs font-semibold ${sandboxStep >= 1 ? isDarkMode ? 'text-indigo-400' : 'text-teal-600' : 'text-slate-500'}`}>
                          <span>01 Uploading street photo...</span>
                          {sandboxStep > 1 ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Clock className="w-3.5 h-3.5" />}
                        </div>
                        <div className={`flex items-center justify-between text-xs font-semibold ${sandboxStep >= 2 ? isDarkMode ? 'text-indigo-400' : 'text-teal-600' : 'text-slate-500'}`}>
                          <span>02 Running Gemini Vision...</span>
                          {sandboxStep > 2 ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Clock className="w-3.5 h-3.5" />}
                        </div>
                        <div className={`flex items-center justify-between text-xs font-semibold ${sandboxStep >= 3 ? isDarkMode ? 'text-indigo-400' : 'text-teal-600' : 'text-slate-500'}`}>
                          <span>03 Matching duplications...</span>
                          {sandboxStep > 3 ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Clock className="w-3.5 h-3.5" />}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* SIMULATED RESULTS CARD */}
                  {sandboxStep === 4 && sandboxResult && (
                    <div className="w-full space-y-3 text-left">
                      <div className="flex items-center justify-between border-b border-slate-500/10 pb-1.5">
                        <span className="text-[10px] font-bold uppercase text-slate-400">Analysis Output</span>
                        <button 
                          onClick={() => setSandboxStep(0)} 
                          className={`text-[10px] hover:underline font-bold ${isDarkMode ? 'text-indigo-400' : 'text-teal-600'}`}
                        >
                          Reset
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-[9px] text-slate-400 block">CATEGORY</span>
                          <span className={`font-bold ${isDarkMode ? 'text-slate-100' : 'text-slate-900'}`}>{sandboxResult.category}</span>
                        </div>
                        <div>
                          <span className="text-[9px] text-slate-400 block">SEVERITY</span>
                          <span className="font-bold text-rose-500">{sandboxResult.severity}</span>
                        </div>
                      </div>
                      <div>
                        <span className="text-[9px] text-slate-400 block">ASSIGNED DEPARTMENT</span>
                        <span className={`text-xs font-semibold ${isDarkMode ? 'text-slate-200' : 'text-slate-800'}`}>{sandboxResult.department}</span>
                      </div>
                      <div className={`p-2.5 rounded-lg text-[11px] leading-relaxed ${
                        isDarkMode ? 'bg-slate-900 text-slate-300 border border-slate-850' : 'bg-teal-50/20 text-slate-700 border border-teal-100/50'
                      }`}>
                        {sandboxResult.aiReasoning}
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] text-emerald-500 font-bold">
                        <Check className="w-3.5 h-3.5" /> Checked: {sandboxResult.duplicateStatus}
                      </div>
                    </div>
                  )}
                </div>

                <button 
                  onClick={runSandboxSimulation}
                  disabled={sandboxStep > 0 && sandboxStep < 4}
                  className={`w-full py-3 mt-4 rounded-xl font-bold text-sm transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    isDarkMode 
                      ? 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-[0_4px_15px_rgba(99,102,241,0.2)]' 
                      : 'bg-[#0a9187] hover:bg-[#087f76] text-white shadow-md shadow-teal-600/10'
                  }`}
                >
                  <Brain className="w-4 h-4 animate-pulse" />
                  {sandboxStep > 0 ? 'Analyzing...' : 'Simulate AI Analysis'}
                </button>
              </div>
            </div>

            {/* Row 2: AI-Powered Verification Pipeline */}
            <div className="space-y-4">
              <div className="text-center">
                <h2 className={`text-2xl font-black tracking-tight ${isDarkMode ? 'text-slate-100' : 'text-slate-900'}`}>AI-Powered Verification Pipeline</h2>
                <p className="text-xs text-slate-400 mt-1">Our four-stage automated lifecycle from mobile uploads to municipal resolutions.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                {[
                  { step: '01', title: 'Upload Image', desc: 'Citizen uploads street concern photo with location markers.', emoji: '📷' },
                  { step: '02', title: 'Gemini Vision Analysis', desc: 'Vision models extract category, severity levels, and route department.', emoji: '🧠' },
                  { step: '03', title: 'Community Verification', desc: 'Ward neighbors support, verify details, and avoid duplication.', emoji: '🤝' },
                  { step: '04', title: 'Issue Resolution', desc: 'Dispatch crews fulfill task repairs, updating verified completions.', emoji: '✅' },
                ].map((p, idx) => (
                  <div key={idx} className={`p-5 border rounded-2xl relative overflow-hidden flex flex-col justify-between min-h-[160px] transition-all duration-300 ease-out hover:scale-[1.03] hover:shadow-[0_0_35px_rgba(99,102,241,0.08)] hover:border-indigo-500/30 ${
                    isDarkMode 
                      ? 'bg-[#090a0f] border-[#1c1d24]' 
                      : 'bg-white border-slate-200 shadow-sm hover:border-teal-500/20 hover:shadow-[0_0_30px_rgba(10,145,135,0.06)]'
                  }`}>
                    <div className="flex items-start justify-between w-full">
                      <span className="text-3xl sm:text-4xl">{p.emoji}</span>
                      <span className={`text-4xl font-black ${isDarkMode ? 'text-[#1c1d24]' : 'text-slate-200'}`}>{p.step}</span>
                    </div>
                    <div className="mt-4">
                      <h4 className={`text-sm font-bold ${isDarkMode ? 'text-slate-100' : 'text-slate-800'}`}>{p.title}</h4>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">{p.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Row 3: Ward Cleanliness Impact Stats */}
            <div className="space-y-4">
              <div className="text-center">
                <h2 className={`text-2xl font-black tracking-tight ${isDarkMode ? 'text-slate-100' : 'text-slate-900'}`}>Ward Cleanliness Impact</h2>
                <p className="text-xs text-slate-400 mt-1">Public statistics representing our community cleanup performance.</p>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: 'REPORTS SUBMITTED', value: totalReports, color: 'text-indigo-500' },
                  { label: 'ISSUES RESOLVED', value: resolvedCount, color: 'text-green-500' },
                  { label: 'AVG RESOLUTION TIME', value: '28 Hours', color: 'text-sky-500' },
                  { label: 'ACTIVE CITIZENS', value: 5, color: 'text-yellow-500' },
                ].map((stat, idx) => (
                  <div key={idx} className={`p-5 border rounded-2xl text-center flex flex-col justify-center items-center transition-all duration-300 ease-out hover:scale-[1.03] hover:shadow-[0_0_35px_rgba(99,102,241,0.08)] hover:border-indigo-500/30 ${
                    isDarkMode 
                      ? 'bg-[#090a0f] border-[#1c1d24]' 
                      : 'bg-white border-slate-200 shadow-sm hover:border-teal-500/20 hover:shadow-[0_0_30px_rgba(10,145,135,0.06)]'
                  }`}>
                    <span className="text-[10px] uppercase font-extrabold tracking-wider text-slate-400 mb-2">{stat.label}</span>
                    <span className={`text-3xl font-black tracking-tight ${stat.color}`}>{stat.value}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Row 4: AI-Generated City Insights */}
            <div className="space-y-4">
              <div>
                <h3 className={`text-lg font-black tracking-tight ${isDarkMode ? 'text-slate-100' : 'text-slate-900'}`}>AI-Generated City Insights</h3>
                <p className="text-xs text-slate-400">Intelligent trends and hotspots flagged automatically by Google AI Models.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  { title: 'AI detected a garbage hotspot.', desc: 'High volume of domestic waste reports filed in last 24h near North Park.', icon: Brain, color: 'text-fuchsia-400 bg-fuchsia-500/5' },
                  { title: 'Ward 7 has increasing water leaks.', desc: 'Sub-surface pipe rupture on Market St is causing potential sinkhole risks.', icon: Info, color: 'text-amber-400 bg-amber-500/5' },
                  { title: '83% of potholes resolved in 3 days.', desc: 'Top performing road dispatch rate cleared successfully this month.', icon: Shield, color: 'text-emerald-400 bg-emerald-500/5' },
                ].map((insight, idx) => (
                  <div key={idx} className={`p-5 border rounded-2xl flex gap-4 transition-all duration-300 ease-out hover:scale-[1.02] hover:shadow-[0_0_35px_rgba(99,102,241,0.08)] hover:border-indigo-500/30 ${
                    isDarkMode 
                      ? 'bg-[#090a0f] border-[#1c1d24]' 
                      : 'bg-white border-slate-200 shadow-sm hover:border-teal-500/20 hover:shadow-[0_0_30px_rgba(10,145,135,0.06)]'
                  }`}>
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-slate-500/10 ${insight.color}`}>
                      <insight.icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className={`text-xs font-black leading-tight ${isDarkMode ? 'text-slate-100' : 'text-slate-800'}`}>{insight.title}</h4>
                      <p className="text-[11px] text-slate-400 leading-normal mt-1.5">{insight.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Row 5: Live Map Widget */}
            <div className={`p-6 border rounded-2xl transition-all duration-300 ease-out hover:scale-[1.01] hover:shadow-[0_0_35px_rgba(99,102,241,0.06)] hover:border-indigo-500/25 ${
              isDarkMode 
                ? 'bg-[#1d1d1d] border-[#1c1d24]' 
                : 'bg-white border-slate-200 shadow-lg hover:border-teal-500/20 hover:shadow-[0_0_30px_rgba(10,145,135,0.06)]'
            }`}>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4">
                <div>
                  <h3 className={`text-lg font-black tracking-tight ${isDarkMode ? 'text-slate-100' : 'text-slate-900'}`}>Live Community Map</h3>
                  <p className="text-xs text-slate-400">Search and filter active reports verified by the citizen network.</p>
                </div>
                <button 
                  onClick={handleFullscreenMap}
                  className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                    isDarkMode ? 'bg-[#0d0e12] border-slate-800 text-slate-300 hover:bg-slate-800' : 'bg-white border-slate-300 text-slate-700 shadow-sm'
                  }`}
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Fullscreen Map View
                </button>
              </div>

              {/* Map embed viewport */}
              <div className="h-[300px] rounded-xl overflow-hidden relative">
                <LeafletMapContainer 
                  containerId="home-embedded-map"
                  centerCoord={userLiveCoords || [37.7785, -122.4114]}
                  reportsList={reports}
                  showToast={showToast}
                />
              </div>
            </div>

            {/* Row 6: Weekly Missions & Leaderboard Bento Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              
              {/* Left Side: Weekly Missions */}
              <div className={`lg:col-span-7 p-6 border rounded-2xl flex flex-col justify-between transition-all duration-300 ease-out hover:scale-[1.015] hover:shadow-[0_0_35px_rgba(99,102,241,0.08)] hover:border-indigo-500/30 ${
                isDarkMode 
                  ? 'bg-[#000000] border-[#1c1d24]' 
                  : 'bg-white border-slate-200 shadow-lg hover:border-teal-500/20 hover:shadow-[0_0_30px_rgba(10,145,135,0.06)]'
              }`}>
                <div className="mb-4">
                  <div className="flex items-center gap-1.5">
                    <Award className="w-5 h-5 text-amber-400" />
                    <h3 className={`text-lg font-black tracking-tight ${isDarkMode ? 'text-slate-100' : 'text-slate-900'}`}>Weekly Missions & Gamification</h3>
                  </div>
                  <p className="text-xs text-slate-400">Accumulate hero points, unlock special titles, and claim municipal badges.</p>
                </div>

                <div className="space-y-4">
                  {challengesState.map((chal) => (
                    <div key={chal.id} className={`p-4 border rounded-xl relative overflow-hidden transition-all duration-300 hover:border-indigo-500/20 ${
                      isDarkMode ? 'bg-black/40 border-[#1c1d24]' : 'bg-slate-50 border-slate-150'
                    }`}>
                      <div className="flex items-start justify-between gap-4 mb-2">
                        <div>
                          <h4 className={`text-xs font-black ${isDarkMode ? 'text-slate-100' : 'text-slate-800'}`}>{chal.title}</h4>
                          <p className="text-[10px] text-slate-400 mt-0.5">{chal.description}</p>
                        </div>
                        <span className="text-[10px] font-extrabold text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 px-2 py-0.5 rounded shrink-0">
                          +{chal.points} pts
                        </span>
                      </div>

                      {/* Progress bar */}
                      <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                        <div 
                          className={`h-full rounded-full ${chal.completed ? 'bg-emerald-500' : 'bg-indigo-500'}`}
                          style={{ width: `${chal.progress}%` }}
                        />
                      </div>
                      
                      <div className="flex items-center justify-between mt-1.5 text-[9px] text-slate-500">
                        <span>Progress: {chal.progress}%</span>
                        {chal.completed ? (
                          <span className="text-emerald-400 font-bold flex items-center gap-1">
                            <Check className="w-3 h-3" /> Mission Accomplished
                          </span>
                        ) : (
                          <span>Active Challenge</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right Side: Community Leaderboard Widget */}
              <div className={`lg:col-span-5 p-6 border rounded-2xl flex flex-col justify-between transition-all duration-300 ease-out hover:scale-[1.015] hover:shadow-[0_0_35px_rgba(99,102,241,0.08)] hover:border-indigo-500/30 ${
                isDarkMode 
                  ? 'bg-[#1d1d1d] border-[#1c1d24]' 
                  : 'bg-white border-slate-200 shadow-lg hover:border-teal-500/20 hover:shadow-[0_0_30px_rgba(10,145,135,0.06)]'
              }`}>
                <div>
                  <div className="flex items-center gap-1.5 mb-1">
                    <Users className="w-4.5 h-4.5 text-indigo-400" />
                    <h3 className={`text-lg font-black tracking-tight ${isDarkMode ? 'text-slate-100' : 'text-slate-900'}`}>Community Leaderboard</h3>
                  </div>
                  <p className="text-xs text-slate-400 mb-4">Top contributors improving the district.</p>
                </div>

                <div className="space-y-3 flex-1 overflow-y-auto max-h-[220px]">
                  {leaderboardState.slice(0, 3).map((item) => (
                    <div key={item.name} className={`flex items-center justify-between p-2.5 rounded-xl border ${
                      isDarkMode ? 'bg-black/20 border-slate-850' : 'bg-slate-50 border-slate-100'
                    }`}>
                      <div className="flex items-center gap-2.5">
                        <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ${
                          item.rank === 1 
                            ? 'bg-amber-400 text-slate-950' 
                            : item.rank === 2 
                              ? 'bg-slate-300 text-slate-950' 
                              : 'bg-amber-600/30 text-amber-400'
                        }`}>
                          {item.rank}
                        </span>
                        <img src={item.avatar} alt="Hero" className={`w-8 h-8 rounded-full object-cover border ${isDarkMode ? 'border-slate-700' : 'border-slate-200'}`} />
                        <div>
                          <h4 className={`text-xs font-bold leading-none ${isDarkMode ? 'text-slate-200' : 'text-slate-800'}`}>{item.name}</h4>
                          <span className="text-[9px] text-indigo-400 uppercase font-semibold leading-none mt-1 inline-block">LVL {item.level}</span>
                        </div>
                      </div>
                      <span className="text-xs font-black text-indigo-400 shrink-0">{item.points} pts</span>
                    </div>
                  ))}
                </div>

                <button 
                  onClick={() => setCurrentTab('leaderboard')}
                  className={`w-full py-2.5 mt-4 border rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    isDarkMode ? 'bg-[#000000] border-slate-800 text-slate-300 hover:bg-slate-800' : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  View Full Standings
                </button>
              </div>
            </div>

          </div>
        )}

        {/* ======================================= */}
        {/* TAB: SCAN ISSUE */}
        {/* ======================================= */}
        {currentTab === 'scan' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-black tracking-tight flex items-center gap-2">
                Google AI Vision Report Scan <Brain className="w-5 h-5 text-indigo-400" />
              </h2>
              <p className="text-xs text-slate-400 mt-1">Upload street concern photo, click AI Analysis, verify automatically generated fields, and submit.</p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              
              {/* Form Input fields */}
              <div className={`lg:col-span-7 p-6 border rounded-2xl space-y-6 ${
                isDarkMode ? 'bg-[#090a0f] border-[#1c1d24]' : 'bg-white border-slate-200 shadow-lg'
              }`}>
                
                {/* File Upload Zone */}
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Upload Street Photo / Video</label>
                  <div className={`border-2 border-dashed rounded-xl p-6 text-center relative overflow-hidden transition-all ${
                    uploadedFileUrl 
                      ? 'border-indigo-500/50 bg-indigo-500/5' 
                      : isDarkMode 
                        ? 'border-slate-800 bg-slate-950/40 hover:border-slate-700' 
                        : 'border-slate-300 bg-slate-50 hover:border-slate-400 shadow-inner'
                  }`}>
                    {uploadedFileUrl ? (
                      <div className="space-y-3">
                        <img 
                          src={uploadedFileUrl} 
                          alt="Street upload preview" 
                          className="max-h-[180px] mx-auto rounded-lg object-cover border border-slate-700"
                        />
                        <div className="flex items-center justify-center gap-2">
                          <span className="text-xs font-bold text-indigo-400">Photo successfully uploaded</span>
                          <button 
                            onClick={() => { setUploadedFileUrl(''); setUploadedFile(null); }}
                            className="p-1 rounded-full bg-rose-500/20 text-rose-400 hover:bg-rose-500/30 transition-colors"
                            title="Clear image"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-4 py-3">
                        <Upload className="w-10 h-10 text-slate-500 mx-auto" />
                        <div>
                          <label className="cursor-pointer font-bold text-sm text-indigo-400 hover:underline">
                            Click to select file
                            <input 
                              type="file" 
                              accept="image/*" 
                              onChange={handleFileUpload} 
                              className="hidden" 
                            />
                          </label>
                          <span className="text-slate-400 font-semibold"> or drag media here</span>
                        </div>
                        <p className="text-[10px] text-slate-500">Supports JPG, PNG, WEBP, MP4 (max 10MB)</p>
                      </div>
                    )}
                  </div>

                  {/* Preset Quick Select for instant demo! */}
                  {!uploadedFileUrl && (
                    <div className="mt-3 space-y-2">
                      <span className="text-[10px] uppercase font-bold text-slate-400">Quick Simulation Templates:</span>
                      <div className="flex flex-wrap gap-2">
                        {PRESET_MOCK_PHOTOS.map((p) => (
                          <button
                            key={p.name}
                            type="button"
                            onClick={() => selectPresetForScan(p)}
                            className={`px-2.5 py-1.5 rounded-lg text-[10px] border font-bold transition-all ${
                              isDarkMode 
                                ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800' 
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 shadow-sm'
                            }`}
                          >
                            {p.name.split('_')[0]} Sample
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Description input */}
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Brief Description Notes</label>
                  <textarea 
                    value={descriptionNotes}
                    onChange={(e) => setDescriptionNotes(e.target.value)}
                    placeholder="Provide details about the issue location, damage severity, or hazard context..."
                    rows={3}
                    className={`w-full px-4 py-3 text-sm rounded-xl border outline-none resize-none transition-all ${
                      isDarkMode 
                        ? 'bg-slate-950/60 border-slate-800 text-slate-300 focus:border-indigo-500/50' 
                        : 'bg-slate-50 border-slate-200 text-slate-800 focus:border-teal-500/50 shadow-inner'
                    }`}
                  />
                </div>

                {/* Category Select */}
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Selected Category</label>
                  <select
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    className={`w-full px-4 py-3 text-sm rounded-xl border outline-none ${
                      isDarkMode ? 'bg-slate-950/60 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-800'
                    }`}
                  >
                    <option value="Pothole">Pothole</option>
                    <option value="Water Leakage">Water Leakage</option>
                    <option value="Damaged Streetlight">Damaged Streetlight</option>
                    <option value="Waste Management">Waste Management</option>
                    <option value="Public Infrastructure">Public Infrastructure</option>
                  </select>
                </div>

                {/* Clickable Map Coordinates Selector */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider">Select Pin Location</label>
                    <span className="text-[10px] font-bold text-indigo-400">Click map to adjust dispatch target</span>
                  </div>
                  
                  {/* Address Display Box */}
                  <div className={`p-2.5 mb-2.5 rounded-lg flex items-center gap-2.5 border ${
                    isDarkMode ? 'bg-slate-950/80 border-slate-850' : 'bg-slate-50 border-slate-150'
                  }`}>
                    <MapPin className="w-4 h-4 text-rose-500" />
                    <div className="text-left">
                      <p className="text-[11px] font-bold text-slate-200">{pinAddress}</p>
                      <p className="text-[9px] text-slate-500 mt-0.5">Coordinates: [{pinCoordinates[0].toFixed(5)}, {pinCoordinates[1].toFixed(5)}]</p>
                    </div>
                  </div>

                  <div className="h-[220px] rounded-xl overflow-hidden relative">
                    <LeafletMapContainer 
                      containerId="scan-form-map"
                      centerCoord={userLiveCoords || [37.7749, -122.4194]}
                      interactive={true}
                      onPinSelected={setPinCoordinates}
                      onAddressSelected={setPinAddress}
                      showToast={showToast}
                    />
                  </div>
                </div>

                {/* Big Simulate AI Analysis Button */}
                <button 
                  onClick={triggerScanAnalysis}
                  disabled={scanStep === 1 || !uploadedFileUrl}
                  className={`w-full py-4 rounded-xl font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 transform active:scale-95 cursor-pointer ${
                    !uploadedFileUrl 
                      ? 'bg-slate-500/10 text-slate-500 cursor-not-allowed border border-slate-500/10'
                      : scanStep === 1
                        ? 'bg-indigo-600/50 text-white cursor-wait animate-pulse'
                        : 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-[0_4px_15px_rgba(99,102,241,0.2)]'
                  }`}
                >
                  <Brain className={`w-5 h-5 ${scanStep === 1 ? 'animate-spin' : ''}`} />
                  {scanStep === 1 ? 'Gemini Analyzing Vision Details...' : 'Simulate AI Analysis'}
                </button>
              </div>

              {/* Gemini Agent Side results */}
              <div className="lg:col-span-5 space-y-6">
                
                {/* Gemini Model Details Info box */}
                <div className={`p-6 border rounded-2xl flex flex-col justify-between h-full ${
                  isDarkMode ? 'bg-[#090a0f] border-[#1c1d24]' : 'bg-white border-slate-200 shadow-md'
                }`}>
                  <div>
                    <div className="flex items-center justify-between border-b border-slate-500/10 pb-3 mb-4">
                      <div className="flex items-center gap-2">
                        <Brain className={`w-4.5 h-4.5 ${isDarkMode ? 'text-indigo-400' : 'text-[#0a9187]'}`} />
                        <span className={`text-xs font-bold tracking-wider uppercase ${isDarkMode ? 'text-slate-200' : 'text-slate-800'}`}>Gemini Agent Engine</span>
                      </div>
                      <span className={`text-[9px] font-extrabold uppercase px-2 py-0.5 rounded border ${
                        isDarkMode 
                          ? 'bg-indigo-500/10 text-indigo-400 border-indigo-500/25' 
                          : 'bg-teal-50 text-[#0a9187] border-teal-100'
                      }`}>GEMINI-3.5-FLASH</span>
                    </div>

                    {/* Pending state */}
                    {!scanResult && scanStep === 0 && (
                      <div className="py-12 text-center space-y-4">
                        <div className="w-16 h-16 rounded-full bg-slate-500/5 border border-slate-500/10 flex items-center justify-center mx-auto">
                          <Upload className="w-6 h-6 text-slate-500" />
                        </div>
                        <p className="text-xs text-slate-400 max-w-xs mx-auto leading-relaxed">
                          Upload a photo and click analysis to display Gemini's municipal assessment reasoning, resolution timeframe guidelines, and duplication metrics.
                        </p>
                      </div>
                    )}

                    {/* Scanning Loading state */}
                    {scanStep === 1 && (
                      <div className="py-12 text-center space-y-4 animate-pulse">
                        <div className="relative mx-auto w-16 h-16 rounded-full bg-indigo-500/5 border border-indigo-500/20 flex items-center justify-center">
                          <Brain className={`w-7 h-7 animate-bounce ${isDarkMode ? 'text-indigo-400' : 'text-[#0a9187]'}`} />
                        </div>
                        <p className={`text-xs font-bold ${isDarkMode ? 'text-indigo-400' : 'text-[#0a9187]'}`}>Analyzing Photo details...</p>
                        <p className="text-[10px] text-slate-500 max-w-xs mx-auto">
                          Running Computer Vision and matching against district geographical coordinates database.
                        </p>
                      </div>
                    )}

                    {/* Analysis Completed Output */}
                    {scanResult && scanStep === 2 && (
                      <div className="space-y-4 animate-fade-in">
                        <div className={`p-3.5 rounded-xl border flex items-center justify-between ${
                          isDarkMode ? 'bg-indigo-500/5 border-indigo-500/15' : 'bg-emerald-500/5 border-emerald-500/15'
                        }`}>
                          <div className="flex items-center gap-2">
                            <CheckCircle className="w-4.5 h-4.5 text-emerald-500" />
                            <span className={`text-[11px] font-bold ${isDarkMode ? 'text-slate-200' : 'text-slate-800'}`}>Municipal Assessment Approved</span>
                          </div>
                          <span className="text-[9px] font-extrabold text-emerald-500 uppercase bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">VERIFIED</span>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <div className={`p-3 rounded-xl border ${isDarkMode ? 'bg-slate-950/60 border-slate-880' : 'bg-slate-50 border-slate-150'}`}>
                            <span className="text-[9px] text-slate-400 block font-semibold">CLASSIFICATION</span>
                            <span className={`font-extrabold ${isDarkMode ? 'text-slate-100' : 'text-slate-900'}`}>{scanResult.category}</span>
                          </div>
                          <div className={`p-3 rounded-xl border ${isDarkMode ? 'bg-slate-950/60 border-slate-880' : 'bg-slate-50 border-slate-150'}`}>
                            <span className="text-[9px] text-slate-400 block font-semibold">SEVERITY VALUE</span>
                            <span className={`font-extrabold ${getSeverityStyle(scanResult.severity)}`}>{scanResult.severity}</span>
                          </div>
                        </div>

                        <div className={`p-3 rounded-xl border text-xs ${isDarkMode ? 'bg-slate-950/60 border-slate-880' : 'bg-slate-50 border-slate-150'}`}>
                          <span className="text-[9px] text-slate-400 block font-semibold">ASSIGNED DIVISION</span>
                          <span className={`font-bold ${isDarkMode ? 'text-slate-100' : 'text-slate-900'}`}>{scanResult.department}</span>
                        </div>

                        <div className={`p-3 rounded-xl border text-xs ${isDarkMode ? 'bg-slate-950/60 border-slate-880' : 'bg-slate-50 border-slate-150'}`}>
                          <span className="text-[9px] text-slate-400 block font-semibold">SLA RESOLUTION WINDOW</span>
                          <span className={`font-bold flex items-center gap-1.5 mt-0.5 ${isDarkMode ? 'text-slate-100' : 'text-slate-900'}`}>
                            <Clock className="w-3.5 h-3.5 text-sky-500" /> {scanResult.slaHours} Hours Maximum SLA
                          </span>
                        </div>

                        <div className={`p-3.5 rounded-xl border text-xs leading-relaxed space-y-1.5 ${
                          isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-teal-50/20 border-teal-100/50'
                        }`}>
                          <span className={`text-[9px] font-extrabold uppercase tracking-wider ${isDarkMode ? 'text-indigo-400' : 'text-[#0a9187]'}`}>AI Assessment Reasoning</span>
                          <p className={`font-medium text-[11px] leading-relaxed ${isDarkMode ? 'text-slate-300' : 'text-slate-700'}`}>{scanResult.aiReasoning}</p>
                        </div>

                        <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-500">
                          <CheckCircle className="w-4 h-4" />
                          <span>Status: {scanResult.duplicateStatus}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Submit Final dispatch report */}
                  {scanResult && (
                    <button 
                      onClick={handleSubmitReport}
                      disabled={submittingReport}
                      className={`w-full py-4 mt-6 rounded-xl font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 transform active:scale-95 ${
                        submittingReport 
                          ? 'bg-slate-500/10 text-slate-500 cursor-wait'
                          : isDarkMode 
                            ? 'bg-indigo-600 hover:bg-indigo-700 text-white' 
                            : 'bg-teal-600 hover:bg-teal-700 text-white'
                      }`}
                    >
                      <Check className="w-5 h-5" />
                      {submittingReport ? 'Dispatching Work Ticket...' : 'Submit Final Dispatch Report'}
                    </button>
                  )}
                </div>

              </div>
            </div>
          </div>
        )}

        {/* ======================================= */}
        {/* TAB: LIVE MAP */}
        {/* ======================================= */}
        {currentTab === 'map' && (
          <div className="space-y-6">
            {!selectedReport ? (
              <>
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-black tracking-tight flex items-center gap-2">
                  Live Community Map <MapPin className="w-5.5 h-5.5 text-rose-500" />
                </h2>
                <p className="text-xs text-slate-400 mt-1">Explore, search, upvote, and support local community reports across your municipality coordinates.</p>
              </div>
            </div>

            {/* Grid layout with Map in Left (9 cols) and sidebar on Right (3 cols) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              
              {/* Map & Filters Bento Card */}
              <div className="lg:col-span-8 flex flex-col gap-4">
                {/* Search / Filters header */}
                <div className={`p-4 border rounded-xl grid grid-cols-1 md:grid-cols-3 gap-3 ${
                  isDarkMode ? 'bg-[#090a0f] border-[#1c1d24]' : 'bg-white border-slate-200 shadow-sm'
                }`}>
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                    <input 
                      type="text" 
                      placeholder="Search issue tags or notes..." 
                      value={mapSearch}
                      onChange={(e) => setMapSearch(e.target.value)}
                      className={`w-full pl-9 pr-4 py-2 text-xs rounded-lg border outline-none ${
                        isDarkMode ? 'bg-slate-950/60 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    />
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <select
                      value={mapCategory}
                      onChange={(e) => setMapCategory(e.target.value)}
                      className={`w-full py-2 text-xs px-2 rounded-lg border outline-none ${
                        isDarkMode ? 'bg-slate-950/60 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      <option value="All">All Categories</option>
                      <option value="Pothole">Pothole</option>
                      <option value="Water Leakage">Water Leakage</option>
                      <option value="Damaged Streetlight">Damaged Streetlight</option>
                      <option value="Waste Management">Waste Management</option>
                      <option value="Public Infrastructure">Public Infrastructure</option>
                    </select>
                  </div>

                  <select
                    value={mapStatus}
                    onChange={(e) => setMapStatus(e.target.value)}
                    className={`w-full py-2 text-xs px-2 rounded-lg border outline-none ${
                      isDarkMode ? 'bg-slate-950/60 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    <option value="All">All Statuses</option>
                    <option value="Reported">Reported</option>
                    <option value="Verified">Verified</option>
                    <option value="Scheduled">Scheduled</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Resolved">Resolved</option>
                  </select>
                </div>

                {/* Main Full Leaflet map area */}
                <div className={`h-[480px] border rounded-2xl overflow-hidden relative ${
                  isDarkMode ? 'border-slate-800 shadow-xl shadow-slate-950/25' : 'border-slate-200 shadow-lg'
                }`}>
                  <LeafletMapContainer 
                    containerId="live-map-full"
                    centerCoord={userLiveCoords || [37.7785, -122.4114]}
                    interactive={true}
                    showToast={showToast}
                    reportsList={reports.filter(r => {
                      const matchSearch = r.title.toLowerCase().includes(mapSearch.toLowerCase()) || r.description.toLowerCase().includes(mapSearch.toLowerCase());
                      const matchCat = mapCategory === 'All' || r.category === mapCategory;
                      const matchStat = mapStatus === 'All' || r.status === mapStatus;
                      return matchSearch && matchCat && matchStat;
                    })}
                  />
                </div>
              </div>

              {/* Sidebar Active Issue reports feed list (4 cols) */}
              <div className="lg:col-span-4 flex flex-col gap-4">
                <div className={`p-4 border rounded-2xl flex-1 flex flex-col ${
                  isDarkMode ? 'bg-[#090a0f] border-[#1c1d24]' : 'bg-white border-slate-200 shadow-lg'
                }`}>
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 border-b border-slate-500/10 pb-2 mb-3">Live Issue List ({reports.length})</span>
                  
                  <div className="space-y-3 flex-1 overflow-y-auto max-h-[440px] pr-1">
                    {reports
                      .filter(r => {
                        const matchSearch = r.title.toLowerCase().includes(mapSearch.toLowerCase()) || r.description.toLowerCase().includes(mapSearch.toLowerCase());
                        const matchCat = mapCategory === 'All' || r.category === mapCategory;
                        const matchStat = mapStatus === 'All' || r.status === mapStatus;
                        return matchSearch && matchCat && matchStat;
                      })
                      .map((rep) => (
                        <div 
                          key={rep.id} 
                          onClick={() => setSelectedReport(rep)}
                          className={`p-3 border rounded-xl cursor-pointer transition-all ${
                            selectedReport?.id === rep.id 
                              ? isDarkMode 
                                ? 'bg-indigo-500/10 border-indigo-500/40 text-indigo-200' 
                                : 'bg-teal-500/5 border-teal-500/30 text-teal-800'
                              : isDarkMode 
                                ? 'bg-slate-950/40 border-slate-850 hover:bg-slate-950/80 text-slate-100' 
                                : 'bg-slate-50 border-slate-150 hover:bg-slate-100/50 text-slate-800 shadow-sm'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2.5 mb-1.5">
                            <div>
                              <h4 className="text-xs font-black">{rep.title}</h4>
                              <p className="text-[10px] text-slate-400 mt-0.5">{rep.locationName.split(',')[0]}</p>
                            </div>
                            <span className={`text-[8px] font-extrabold uppercase px-1.5 py-0.5 rounded shrink-0 ${getStatusStyle(rep.status)}`}>
                              {rep.status}
                            </span>
                          </div>

                          <p className="text-[10px] text-slate-400 line-clamp-2 leading-relaxed mb-2.5">{rep.description}</p>

                          <div className="flex items-center justify-between border-t border-slate-500/5 pt-2 text-[9px] text-slate-500">
                            <span className="font-semibold">{rep.category}</span>
                            <div className="flex items-center gap-1">
                              <span className="font-bold text-slate-300">{rep.votes} votes</span>
                              <button 
                                onClick={(e) => handleVoteReport(rep.id, e)}
                                className={`p-1 rounded bg-slate-500/5 border hover:bg-slate-500/15 ${
                                  rep.userVoted ? 'text-indigo-400' : 'text-slate-400'
                                }`}
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              </div>

            </div>
          </>
        ) : (
          /* Full Detailed Report Page View (exact replica of user's details mockups) */
          <div className={`space-y-6 animate-fade-in ${isDarkMode ? 'text-slate-100' : 'text-slate-850'}`}>
            {/* Back Link Header */}
            <div className="flex items-center justify-between">
              <button 
                onClick={() => setSelectedReport(null)}
                className={`flex items-center gap-2 text-xs font-black uppercase tracking-widest transition-colors py-2 px-3 border rounded-lg cursor-pointer ${
                  isDarkMode 
                    ? 'bg-[#090a0f] border-slate-800 text-slate-400 hover:text-white' 
                    : 'bg-white border-slate-200 text-slate-500 hover:text-slate-850 shadow-sm'
                }`}
              >
                <ChevronRight className="w-4 h-4 transform rotate-180" /> Back to Live Map
              </button>
              <span className="text-xs font-black text-slate-500 font-mono tracking-widest text-right">
                CASE RECORD: {selectedReport.id}
              </span>
            </div>

            {/* Two Column Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              
              {/* Left Column: Media & Details (8 cols) */}
              <div className="lg:col-span-8 space-y-6">
                {/* Large Image Banner with Title Overlay */}
                <div className={`relative h-[380px] rounded-2xl overflow-hidden border ${
                  isDarkMode ? 'border-slate-850 shadow-xl shadow-slate-950/45' : 'border-slate-200'
                }`}>
                  <img 
                    src={selectedReport.imageUrl || (
                      selectedReport.category.toLowerCase().includes('garbage') || selectedReport.category.toLowerCase().includes('sanitation') || selectedReport.category.toLowerCase().includes('waste')
                        ? 'https://images.unsplash.com/photo-1532996122724-e3c354a0b15b?auto=format&fit=crop&q=80&w=1200'
                        : selectedReport.category.toLowerCase().includes('pothole') || selectedReport.category.toLowerCase().includes('road')
                          ? 'https://images.unsplash.com/photo-1515162305285-0293e4767cc2?auto=format&fit=crop&q=80&w=1200'
                          : selectedReport.category.toLowerCase().includes('water') || selectedReport.category.toLowerCase().includes('leakage') || selectedReport.category.toLowerCase().includes('pipe')
                            ? 'https://images.unsplash.com/photo-1585338107529-13afc5f02586?auto=format&fit=crop&q=80&w=1200'
                            : selectedReport.category.toLowerCase().includes('streetlight') || selectedReport.category.toLowerCase().includes('light')
                              ? 'https://images.unsplash.com/photo-1509021436665-8f07dbf5bf1d?auto=format&fit=crop&q=80&w=1200'
                              : 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&q=80&w=1200'
                    )} 
                    alt={selectedReport.title} 
                    className="w-full h-full object-cover animate-fade-in" 
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent flex flex-col justify-end p-6">
                    <h3 className="text-2xl md:text-3xl font-black text-slate-100 tracking-tight leading-none mb-1">
                      {selectedReport.title}
                    </h3>
                    <p className="flex items-center gap-1.5 text-xs text-slate-300 mt-2 font-semibold">
                      <MapPin className="w-4 h-4 text-rose-500 shrink-0" /> {selectedReport.locationName}
                    </p>
                  </div>
                </div>

                {/* Badge Row */}
                <div className="flex flex-wrap items-center gap-3">
                  <span className={`text-xs font-black uppercase px-3.5 py-1.5 rounded-full border ${getSeverityStyle(selectedReport.severity)}`}>
                    Severity: {selectedReport.severity}
                  </span>
                  <span className={`text-xs font-black uppercase px-3.5 py-1.5 rounded-full border ${getStatusStyle(selectedReport.status)}`}>
                    Status: {selectedReport.status === 'Reported' ? 'Submitted' : selectedReport.status}
                  </span>
                  <span className="text-xs font-black uppercase px-3.5 py-1.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 flex items-center gap-1.5">
                    <Wrench className="w-3.5 h-3.5" /> {selectedReport.category}
                  </span>
                </div>

                {/* CITIZEN DESCRIPTION */}
                <div className="space-y-2">
                  <span className="text-xs uppercase font-black text-slate-400 tracking-wider block font-bold">CITIZEN DESCRIPTION</span>
                  <p className={`text-sm leading-relaxed font-medium ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                    {selectedReport.description}
                  </p>
                </div>

                {/* Gemini AI Summary Box */}
                <div className="p-5 rounded-2xl border bg-indigo-950/10 border-indigo-500/20 relative overflow-hidden space-y-4">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/5 rounded-full blur-2xl pointer-events-none" />
                  <div className="flex items-center gap-2">
                    <Brain className="w-5 h-5 text-indigo-400 shrink-0" />
                    <span className="text-xs font-black uppercase tracking-wider text-indigo-400 font-bold">Gemini AI Intelligence Summary</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">ASSIGNED DEPARTMENT</span>
                      <span className={`font-extrabold block mt-1 text-sm ${isDarkMode ? 'text-slate-200' : 'text-slate-800'}`}>{selectedReport.department || 'City Sanitation & Waste Bureau'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">URGENCY ASSESSMENT</span>
                      <span className={`font-extrabold block mt-1 text-sm ${isDarkMode ? 'text-slate-200' : 'text-slate-800'}`}>
                        {selectedReport.severity === 'Critical' || selectedReport.severity === 'High' ? 'Urgent' : 'Normal'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Discussions & Comments Block */}
                <div className={`p-6 border rounded-2xl space-y-5 ${isDarkMode ? 'bg-[#090a0f] border-[#1c1d24]' : 'bg-white border-slate-200 shadow-sm'}`}>
                  <div className="flex items-center gap-2 border-b border-slate-500/10 pb-3">
                    <MessageSquare className="w-5 h-5 text-sky-400" />
                    <h4 className={`text-sm font-black uppercase tracking-wider font-bold ${isDarkMode ? 'text-slate-200' : 'text-slate-800'}`}>Discussions & Comments ({reportComments[selectedReport.id]?.length || 0})</h4>
                  </div>

                  {/* Comment list */}
                  <div className="space-y-4 max-h-[300px] overflow-y-auto pr-2">
                    {reportComments[selectedReport.id] && reportComments[selectedReport.id].length > 0 ? (
                      reportComments[selectedReport.id].map((comm) => (
                        <div key={comm.id} className={`flex gap-3 items-start p-3 rounded-xl border animate-fade-in ${isDarkMode ? 'bg-slate-950/60 border-slate-900' : 'bg-slate-50 border-slate-200 shadow-sm'}`}>
                          <img src={comm.avatar} alt={comm.author} className={`w-8 h-8 rounded-full border shrink-0 object-cover ${isDarkMode ? 'border-slate-800' : 'border-slate-200'}`} referrerPolicy="no-referrer" />
                          <div className="space-y-1 flex-1">
                            <div className="flex items-center justify-between">
                              <span className={`font-black text-xs ${isDarkMode ? 'text-white' : 'text-slate-800'}`}>{comm.author}</span>
                              <span className="text-[9px] font-bold text-slate-500 font-mono">{comm.timestamp}</span>
                            </div>
                            <p className={`text-xs leading-relaxed ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>{comm.text}</p>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="py-8 text-center text-slate-500 text-xs italic">
                        No comments filed yet. Be the first to start the discussion!
                      </div>
                    )}
                  </div>

                  {/* Add comment input */}
                  <div className="flex gap-2 pt-2 border-t border-slate-500/5">
                    <input 
                      type="text"
                      placeholder="Add details, updates or verification info..."
                      value={newCommentText}
                      onChange={(e) => setNewCommentText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          handlePostComment();
                        }
                      }}
                      className={`flex-1 py-2 px-3 text-xs rounded-lg border outline-none ${
                        isDarkMode ? 'bg-slate-950/60 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    />
                    <button 
                      onClick={handlePostComment}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-lg text-xs font-bold uppercase tracking-wider transition-colors shrink-0 cursor-pointer"
                    >
                      Comment
                    </button>
                  </div>
                </div>

              </div>

              {/* Right Column: Actions & History (4 cols) */}
              <div className="lg:col-span-4 space-y-6">
                
                {/* COMMUNITY ACTION */}
                <div className={`p-6 border rounded-2xl space-y-4 ${isDarkMode ? 'bg-[#090a0f] border-[#1c1d24]' : 'bg-white border-slate-200 shadow-sm'}`}>
                  <span className="text-xs font-black uppercase text-slate-400 tracking-wider border-b border-slate-500/10 pb-2 block font-bold">COMMUNITY ACTION</span>
                  
                  <div className="space-y-3.5 text-xs font-medium">
                    <div className="flex justify-between items-center">
                      <span className="text-slate-400">Filer:</span>
                      <span className={`font-bold flex items-center gap-1.5 ${isDarkMode ? 'text-white' : 'text-slate-800'}`}>
                        <img src={selectedReport.reporterAvatar} className="w-5 h-5 rounded-full object-cover" referrerPolicy="no-referrer" /> {selectedReport.reporterName}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-400">Submitted:</span>
                      <span className={`font-bold font-mono ${isDarkMode ? 'text-white' : 'text-slate-800'}`}>{new Date(selectedReport.timestamp).toLocaleDateString([], { month: '2-digit', day: '2-digit', year: 'numeric' })}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-400">Verifications:</span>
                      <span className="font-extrabold text-sky-400 font-mono text-sm">{selectedReport.votes} Citizens</span>
                    </div>
                  </div>

                  <button 
                    onClick={(e) => handleVoteReport(selectedReport.id, e)}
                    className={`w-full py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 border cursor-pointer ${
                      selectedReport.userVoted 
                        ? 'bg-indigo-500/10 border-indigo-500/30 text-indigo-400' 
                        : 'bg-blue-600 hover:bg-blue-700 text-white border-transparent hover:shadow-lg hover:shadow-blue-500/15'
                    }`}
                  >
                    <ArrowUp className="w-4 h-4 shrink-0" />
                    {selectedReport.userVoted ? 'Verified & Supported' : 'Verify & Support'}
                  </button>
                </div>

                {/* RESOLUTION HISTORY */}
                <div className={`p-6 border rounded-2xl space-y-4 ${isDarkMode ? 'bg-[#090a0f] border-[#1c1d24]' : 'bg-white border-slate-200 shadow-sm'}`}>
                  <span className="text-xs font-black uppercase text-slate-400 tracking-wider border-b border-slate-500/10 pb-2 block font-bold">RESOLUTION HISTORY</span>
                  
                  <div className={`relative pl-6 space-y-6 before:absolute before:left-2 before:top-1.5 before:bottom-1.5 before:w-0.5 ${isDarkMode ? 'before:bg-slate-800' : 'before:bg-slate-200'}`}>
                    
                    {/* Event 1: Submitted */}
                    <div className="relative space-y-1">
                      <div className="absolute -left-6 top-1.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border border-emerald-500/30 shadow shadow-emerald-500/50" />
                      <h5 className={`text-xs font-black leading-none ${isDarkMode ? 'text-white' : 'text-slate-800'}`}>Submitted {new Date(selectedReport.timestamp).toLocaleDateString([], { month: '2-digit', day: '2-digit', year: 'numeric' })}</h5>
                      <p className="text-[10px] text-slate-400">By: {selectedReport.reporterName}</p>
                    </div>

                    {/* Event 2: Verified */}
                    <div className="relative space-y-1">
                      <div className={`absolute -left-6 top-1.5 w-2.5 h-2.5 rounded-full border ${
                        selectedReport.status !== 'Reported' 
                          ? 'bg-emerald-500 border-emerald-500/30 shadow shadow-emerald-500/50' 
                          : isDarkMode ? 'bg-slate-800 border-transparent' : 'bg-slate-200 border-transparent'
                      }`} />
                      <h5 className={`text-xs font-black leading-none ${selectedReport.status !== 'Reported' ? isDarkMode ? 'text-white' : 'text-slate-800' : 'text-slate-500'}`}>Verified by City Officer</h5>
                      <p className="text-[10px] text-slate-400">Assigned to: {selectedReport.department || 'City Environmental Bureau'}</p>
                    </div>

                    {/* Event 3: Scheduled / Dispatched */}
                    <div className="relative space-y-1">
                      <div className={`absolute -left-6 top-1.5 w-2.5 h-2.5 rounded-full border ${
                        ['Scheduled', 'In Progress', 'Resolved'].includes(selectedReport.status) 
                          ? 'bg-indigo-500 border-indigo-500/30 shadow shadow-indigo-500/50' 
                          : isDarkMode ? 'bg-slate-800 border-transparent' : 'bg-slate-200 border-transparent'
                      }`} />
                      <h5 className={`text-xs font-black leading-none ${['Scheduled', 'In Progress', 'Resolved'].includes(selectedReport.status) ? isDarkMode ? 'text-white' : 'text-slate-800' : 'text-slate-500'}`}>Dispatch Scheduled</h5>
                      <p className="text-[10px] text-slate-400 font-medium">SLA Resolution Target: {selectedReport.slaHours} Hours</p>
                    </div>

                    {/* Event 4: Resolved */}
                    <div className="relative space-y-1">
                      <div className={`absolute -left-6 top-1.5 w-2.5 h-2.5 rounded-full border ${
                        selectedReport.status === 'Resolved' 
                          ? 'bg-teal-500 border-teal-500/30 shadow shadow-teal-500/50' 
                          : isDarkMode ? 'bg-slate-800 border-transparent' : 'bg-slate-200 border-transparent'
                      }`} />
                      <h5 className={`text-xs font-black leading-none ${selectedReport.status === 'Resolved' ? isDarkMode ? 'text-white' : 'text-slate-800' : 'text-slate-500'}`}>Resolved & Closed</h5>
                      <p className="text-[10px] text-slate-400 font-medium">{selectedReport.status === 'Resolved' ? 'Completed successfully.' : 'Resolution pending dispatch.'}</p>
                    </div>

                  </div>
                </div>

                {/* OFFICER ADMINISTRATION CONTROL */}
                <div className={`p-6 border rounded-2xl space-y-4 ${isDarkMode ? 'bg-[#090a0f] border-[#1c1d24]' : 'bg-white border-slate-200 shadow-sm'}`}>
                  <div className="flex items-center gap-1.5 border-b border-slate-500/10 pb-2">
                    <span className="text-xs font-black uppercase text-emerald-400 tracking-widest flex items-center gap-1.5 font-bold">
                      🔒 OFFICER ADMINISTRATION CONTROL
                    </span>
                  </div>

                  {/* Status Buttons */}
                  <div className="space-y-2">
                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block font-bold">STATUS UPDATE</span>
                    <div className="grid grid-cols-3 gap-2">
                      {['Verified', 'In Progress', 'Resolved'].map((stat) => {
                        const btnLabel = stat === 'In Progress' ? 'Dispatched' : stat;
                        const isActive = selectedReport.status === stat;
                        return (
                          <button 
                            key={stat}
                            onClick={() => {
                              setOfficerStatus(stat);
                              handleInstantStatusUpdate(stat);
                            }}
                            className={`py-2 px-1 text-[10px] font-bold rounded-lg uppercase tracking-wider text-center transition-all cursor-pointer ${
                              isActive
                                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 shadow-sm shadow-emerald-500/10'
                                : isDarkMode 
                                  ? 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200' 
                                  : 'bg-slate-100 border border-slate-200 text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            {btnLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Verification Notes */}
                  <div className="space-y-2">
                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block font-bold">VERIFICATION NOTES</span>
                    <textarea 
                      value={officerNotes}
                      onChange={(e) => setOfficerNotes(e.target.value)}
                      placeholder="Provide details on crew allocation, timeline updates or resolutions..."
                      className={`w-full py-2 px-3 text-xs rounded-lg border outline-none h-20 resize-none ${
                        isDarkMode ? 'bg-slate-950/60 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    />
                    <button 
                      onClick={handleSaveNotes}
                      className="w-full py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer"
                    >
                      Save Notes
                    </button>
                  </div>

                  {/* Resolution Image */}
                  <div className="space-y-2">
                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block font-bold">RESOLUTION IMAGE FILE</span>
                    <div className="flex items-center gap-2">
                      <label className={`flex-1 py-2 px-3 text-[10px] rounded-lg font-semibold cursor-pointer text-center border transition-all ${
                        isDarkMode 
                          ? 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200' 
                          : 'bg-slate-100 border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-200'
                      }`}>
                        Choose File
                        <input type="file" className="hidden" onChange={(e) => {
                          showToast('Resolution image attached successfully.', 'success');
                        }} />
                      </label>
                    </div>
                  </div>

                </div>

              </div>

            </div>
          </div>
        )}
      </div>
    )}

        {/* ======================================= */}
        {/* TAB: LEADERBOARD */}
        {/* ======================================= */}
        {currentTab === 'leaderboard' && (
          <div className="space-y-6 max-w-4xl mx-auto">
            <div>
              <h2 className="text-2xl font-black tracking-tight flex items-center gap-2">
                Community Heroes Leaderboard <Award className="w-5.5 h-5.5 text-amber-400 animate-bounce" />
              </h2>
              <p className="text-xs text-slate-400 mt-1">Gaining points by cleaning our city, verifying streets, and reporting hazardous municipal issues.</p>
            </div>

            {/* Leaderboard Table Grid */}
            <div className={`border rounded-2xl p-6 ${
              isDarkMode ? 'bg-[#090a0f] border-[#1c1d24]' : 'bg-white border-slate-200 shadow-xl'
            }`}>
              <div className="flex items-center justify-between border-b border-slate-500/10 pb-3 mb-4">
                <span className="text-xs font-black uppercase text-indigo-400">Rankings Overview</span>
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 bg-amber-400/10 text-amber-400 rounded border border-amber-500/25">Season 1 Active</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest border-b border-slate-500/10">
                      <th className="pb-3 text-center w-12">Rank</th>
                      <th className="pb-3 pl-3">Community Hero</th>
                      <th className="pb-3">Level</th>
                      <th className="pb-3 hidden sm:table-cell">Rewards Badges</th>
                      <th className="pb-3 text-right">Points</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-500/5">
                    {leaderboardState.map((user) => (
                      <tr 
                        key={user.name} 
                        className={`transition-colors ${
                          user.name === userProfile?.name 
                            ? isDarkMode 
                              ? 'bg-indigo-500/5' 
                              : 'bg-teal-500/5'
                            : ''
                        }`}
                      >
                        <td className="py-4 text-center">
                          <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black mx-auto ${
                            user.rank === 1 
                              ? 'bg-amber-400 text-slate-950 shadow' 
                              : user.rank === 2 
                                ? 'bg-slate-300 text-slate-950 shadow' 
                                : user.rank === 3 
                                  ? 'bg-amber-600/30 text-amber-400'
                                  : 'text-slate-400'
                          }`}>
                            {user.rank}
                          </span>
                        </td>
                        <td className="py-4 pl-3">
                          <div className="flex items-center gap-3">
                            <img src={user.avatar} className={`w-9 h-9 rounded-full object-cover shrink-0 border ${isDarkMode ? 'border-slate-700' : 'border-slate-200'}`} />
                            <div>
                              <h4 className={`text-xs font-extrabold flex items-center gap-1.5 ${isDarkMode ? 'text-slate-100' : 'text-slate-800'}`}>
                                {user.name} 
                                {user.name === userProfile?.name && (
                                  <span className="text-[8px] bg-indigo-500 text-white font-extrabold px-1.5 py-0.5 rounded">YOU</span>
                                )}
                              </h4>
                              <p className="text-[9px] text-slate-400 lowercase mt-0.5">{user.name.toLowerCase()}@civichero.org</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-4">
                          <span className="text-xs font-black text-indigo-400 bg-indigo-500/5 px-2 py-1 rounded border border-indigo-500/10">
                            Lvl {user.level}
                          </span>
                        </td>
                        <td className="py-4 hidden sm:table-cell">
                          <div className="flex flex-wrap gap-1">
                            {user.badges.map((badge, idx) => (
                              <span key={idx} className={`text-[9px] font-bold px-2 py-0.5 bg-slate-500/5 border border-slate-500/10 rounded-full ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                                {badge}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-4 text-right text-xs font-black text-indigo-400">
                          {user.points}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ======================================= */}
        {/* TAB: CITY OFFICER PORTAL */}
        {/* ======================================= */}
        {currentTab === 'officer' && (
          <div className="space-y-6 max-w-7xl mx-auto">
            
            {/* Header section */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className={`text-2xl font-black tracking-tight flex items-center gap-2 ${isDarkMode ? 'text-slate-100' : 'text-slate-900'}`}>
                  City Officer Portal <span className={`text-sm px-2.5 py-0.5 rounded-full font-normal ${isDarkMode ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'}`}>🔒 Sec-Level 3</span>
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Evaluate citizen-reported community hazards, review Gemini AI assignments, and dispatch repair crews.
                </p>
              </div>
              <div className="flex items-center gap-3 self-start md:self-auto">
                <button
                  onClick={async () => {
                    setIsRefreshing(true);
                    await fetchAllData();
                    setTimeout(() => setIsRefreshing(false), 800);
                    showToast("Officer Portal dashboard metrics synchronized!", "success");
                  }}
                  className={`p-2 rounded-xl border flex items-center justify-center cursor-pointer transition-all ${
                    isDarkMode 
                      ? 'bg-slate-900/50 border-slate-800 text-slate-300 hover:bg-slate-800' 
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                  title="Synchronize Database Metrics"
                >
                  <svg 
                    className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-indigo-500' : ''}`} 
                    fill="none" 
                    stroke="currentColor" 
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M4 4v5h.582m15.356 2A8.001 8.001 0 1121.21 8.89M9 11l3-3 3 3m-3-3v12" />
                  </svg>
                </button>
                <span className="text-xs font-bold text-slate-400 bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-3 py-1.5 rounded-full uppercase tracking-wider">
                  Officer Duty: {userProfile?.name || 'Jane'}
                </span>
                <span className="text-[10px] uppercase font-bold px-2.5 py-1.5 bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 rounded-lg">
                  ● Core Node Online
                </span>
              </div>
            </div>

            {/* Metrics Bento Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Card 1 */}
              <div className={`p-5 border rounded-2xl flex flex-col justify-between ${
                isDarkMode ? 'bg-[#090a0f] border-[#1c1d24]' : 'bg-white border-slate-200 shadow-sm'
              }`}>
                <span className="text-[10px] uppercase font-black text-slate-400 tracking-widest">TOTAL REPORTS OVERVIEW</span>
                <div className="flex items-baseline gap-2 mt-4">
                  <span className={`text-4xl font-black ${isDarkMode ? 'text-slate-100' : 'text-slate-800'}`}>{reports.length}</span>
                  <span className="text-[10px] text-slate-400 font-bold">LOGGED</span>
                </div>
                <div className="text-[9px] text-slate-500 mt-4 font-bold uppercase tracking-wider">WARD 7 BOUNDARY INDEX</div>
              </div>

              {/* Card 2 */}
              <div className={`p-5 border rounded-2xl flex flex-col justify-between ${
                isDarkMode ? 'bg-[#090a0f] border-[#1c1d24]' : 'bg-white border-slate-200 shadow-sm'
              }`}>
                <span className="text-[10px] uppercase font-black text-cyan-400 tracking-widest">ACTIVE DISPATCH</span>
                <div className="flex items-baseline gap-2 mt-4">
                  <span className="text-4xl font-black text-cyan-400">
                    {reports.filter(r => r.status === 'In Progress' || r.status === 'Scheduled').length}
                  </span>
                  <span className="text-[10px] text-slate-400 font-bold">ON-SITE CREWS</span>
                </div>
                <div className="text-[9px] text-slate-500 mt-4 font-bold uppercase tracking-wider">0 SEVERE ESCALATIONS</div>
              </div>

              {/* Card 3 */}
              <div className={`p-5 border rounded-2xl flex flex-col justify-between ${
                isDarkMode ? 'bg-[#090a0f] border-[#1c1d24]' : 'bg-white border-slate-200 shadow-sm'
              }`}>
                <span className="text-[10px] uppercase font-black text-amber-500 tracking-widest">PENDING VERIFICATION</span>
                <div className="flex items-baseline gap-2 mt-4">
                  <span className="text-4xl font-black text-amber-500">
                    {reports.filter(r => r.status === 'Reported' || r.status === 'Verified').length}
                  </span>
                  <span className="text-[10px] text-slate-400 font-bold">AWAITING REVIEW</span>
                </div>
                <div className="text-[9px] text-slate-500 mt-4 font-bold uppercase tracking-wider">SLA LIMIT: 12 HOURS</div>
              </div>

              {/* Card 4 */}
              <div className={`p-5 border rounded-2xl flex flex-col justify-between ${
                isDarkMode ? 'bg-[#090a0f] border-[#1c1d24]' : 'bg-white border-slate-200 shadow-sm'
              }`}>
                <span className="text-[10px] uppercase font-black text-emerald-400 tracking-widest">RESOLVED PIPELINES</span>
                <div className="flex items-baseline gap-2 mt-4">
                  <span className="text-4xl font-black text-emerald-400">
                    {reports.filter(r => r.status === 'Resolved').length}
                  </span>
                  <span className="text-[10px] text-slate-400 font-bold">COMPLETED</span>
                </div>
                <div className="text-[9px] text-slate-500 mt-4 font-bold uppercase tracking-wider">100% SLA COMPLIANCE RATE</div>
              </div>
            </div>

            {/* Google Gemini AI Daily Dispatch Summary */}
            <div className={`p-5 border rounded-2xl relative overflow-hidden ${
              isDarkMode 
                ? 'bg-indigo-950/10 border-indigo-500/20' 
                : 'bg-indigo-50/50 border-indigo-100 shadow-sm'
            }`}>
              <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500/5 rounded-full blur-3xl pointer-events-none" />
              <div className="flex items-start gap-4">
                <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-400 shrink-0 border border-indigo-500/20 shadow-inner">
                  <Brain className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-xs font-black uppercase tracking-wider text-indigo-400 flex items-center gap-1.5">
                    GOOGLE GEMINI AI DAILY DISPATCH SUMMARY
                  </h3>
                  <p className={`text-xs leading-relaxed font-medium ${isDarkMode ? 'text-slate-300' : 'text-indigo-950'}`}>
                    Total active complaints currently sit at 4 complaints, with 2 flagged as Critical priority. Water leakage leaks in Ward 7 show high sinkhole risks; immediate isolation dispatch is requested for the Market St burst. Streetlight bulb replacements can be deferred to standard routes. Road repairs for school crosswalk potholes in Ward 4 are scheduled for 48 Hours SLA.
                  </p>
                </div>
              </div>
            </div>

            {/* Two Column Section: Live Dispatch Map & Active Hotspots */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Side: Live Dispatch Map (7 cols) */}
              <div className="lg:col-span-7 space-y-3">
                <div className="flex items-center justify-between px-1">
                  <h3 className={`text-xs font-black uppercase tracking-widest ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}>LIVE DISPATCH MAP PREVIEW</h3>
                  <span className="text-[10px] font-mono text-slate-500">ZOOM LEVEL: 13x</span>
                </div>
                <div className={`h-[340px] border rounded-2xl overflow-hidden relative shadow-lg ${
                  isDarkMode ? 'border-[#1c1d24]' : 'border-slate-200'
                }`}>
                  <LeafletMapContainer 
                    containerId="officer-map-preview" 
                    centerCoord={userLiveCoords || [37.7749, -122.4194]} 
                    interactive={true} 
                    reportsList={reports} 
                    selectedId={selectedReport?.id || ''} 
                    showToast={showToast}
                  />
                </div>
              </div>

              {/* Right Side: Active Hotspots (5 cols) */}
              <div className="lg:col-span-5 space-y-3">
                <h3 className={`text-xs font-black uppercase tracking-widest px-1 ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}>ACTIVE HOTSPOTS</h3>
                <div className={`p-5 border rounded-2xl h-[340px] flex flex-col justify-between ${
                  isDarkMode ? 'bg-[#090a0f] border-[#1c1d24]' : 'bg-white border-slate-200 shadow-md'
                }`}>
                  <div className="space-y-4 flex-1 overflow-y-auto pr-1">
                    {/* Hotspot 1 */}
                    <div className={`flex items-center justify-between p-3.5 rounded-xl border ${isDarkMode ? 'bg-slate-950/40 border-slate-800/80' : 'bg-slate-50 border-slate-200 shadow-sm'}`}>
                      <div>
                        <h4 className={`text-xs font-bold ${isDarkMode ? 'text-slate-200' : 'text-slate-800'}`}>Ward 7 - Subsurface Flooding</h4>
                        <p className="text-[10px] text-slate-400 mt-1">High surface erosion detected via water pressure drops</p>
                      </div>
                      <span className="text-[9px] font-extrabold px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/20 text-rose-400 uppercase tracking-wider">
                        Critical
                      </span>
                    </div>

                    {/* Hotspot 2 */}
                    <div className={`flex items-center justify-between p-3.5 rounded-xl border ${isDarkMode ? 'bg-slate-950/40 border-slate-800/80' : 'bg-slate-50 border-slate-200 shadow-sm'}`}>
                      <div>
                        <h4 className={`text-xs font-bold ${isDarkMode ? 'text-slate-200' : 'text-slate-800'}`}>Ward 4 - Potholes Density</h4>
                        <p className="text-[10px] text-slate-400 mt-1">Multiple severe tire craters within school zone radius</p>
                      </div>
                      <span className="text-[9px] font-extrabold px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/20 text-amber-400 uppercase tracking-wider">
                        High
                      </span>
                    </div>

                    {/* Hotspot 3 */}
                    <div className={`flex items-center justify-between p-3.5 rounded-xl border ${isDarkMode ? 'bg-slate-950/40 border-slate-800/80' : 'bg-slate-50 border-slate-200 shadow-sm'}`}>
                      <div>
                        <h4 className={`text-xs font-bold ${isDarkMode ? 'text-slate-200' : 'text-slate-800'}`}>Ward 3 - Litter Accumulation</h4>
                        <p className="text-[10px] text-slate-400 mt-1">Illegal household dumping reported near park boundaries</p>
                      </div>
                      <span className="text-[9px] font-extrabold px-2 py-0.5 rounded bg-blue-500/15 border border-blue-500/20 text-blue-400 uppercase tracking-wider">
                        Medium
                      </span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-850 flex items-center justify-between text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                    <span>SENSORS ONLINE: 14/14</span>
                    <span className="text-indigo-400">AUTOMATIC DISPATCH LINKED</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Two Column Section: Custom SVG Charts */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Left Chart: Complaints Category Distribution */}
              <div className={`p-6 border rounded-2xl flex flex-col justify-between ${
                isDarkMode ? 'bg-[#090a0f] border-[#1c1d24]' : 'bg-white border-slate-200 shadow-md'
              }`}>
                <div className="border-b border-slate-800/40 pb-3 mb-4 flex justify-between items-center">
                  <h3 className={`text-xs font-black uppercase tracking-wider ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>COMPLAINTS CATEGORY DISTRIBUTION</h3>
                  <span className="text-[9px] font-bold text-indigo-400">5 TOTAL</span>
                </div>
                
                <div className="flex flex-col sm:flex-row items-center justify-around gap-6 py-4">
                  {/* Custom SVG Donut Chart */}
                  <div className="relative w-44 h-44 shrink-0">
                    <svg className="w-full h-full transform -rotate-90" viewBox="0 0 120 120">
                      <circle
                        cx="60"
                        cy="60"
                        r="45"
                        fill="transparent"
                        className="stroke-indigo-600 transition-all duration-500"
                        strokeWidth="15"
                        strokeDasharray="113.1 282.74"
                        strokeDashoffset="0"
                      />
                      <circle
                        cx="60"
                        cy="60"
                        r="45"
                        fill="transparent"
                        className="stroke-purple-400 transition-all duration-500"
                        strokeWidth="15"
                        strokeDasharray="113.1 282.74"
                        strokeDashoffset="-113.1"
                      />
                      <circle
                        cx="60"
                        cy="60"
                        r="45"
                        fill="transparent"
                        className="stroke-cyan-400 transition-all duration-500"
                        strokeWidth="15"
                        strokeDasharray="56.54 282.74"
                        strokeDashoffset="-226.2"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className={`text-2xl font-black ${isDarkMode ? 'text-slate-100' : 'text-slate-800'}`}>80%</span>
                      <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">CRITICAL RATE</span>
                    </div>
                  </div>

                  {/* Legends list */}
                  <div className="space-y-3 flex-1 max-w-[180px]">
                    <div className="flex items-center gap-2.5">
                      <span className="w-3 h-3 rounded-full bg-indigo-600 shrink-0" />
                      <div className="min-w-0">
                        <div className={`text-[10px] font-black ${isDarkMode ? 'text-slate-200' : 'text-slate-700'}`}>Pothole / Road Damage</div>
                        <div className="text-[9px] font-semibold text-slate-400 mt-0.5">40% (2 reports)</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span className="w-3 h-3 rounded-full bg-purple-400 shrink-0" />
                      <div className="min-w-0">
                        <div className={`text-[10px] font-black ${isDarkMode ? 'text-slate-200' : 'text-slate-700'}`}>Water Leakage / Pipe Burst</div>
                        <div className="text-[9px] font-semibold text-slate-400 mt-0.5">40% (2 reports)</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span className="w-3 h-3 rounded-full bg-cyan-400 shrink-0" />
                      <div className="min-w-0">
                        <div className={`text-[10px] font-black ${isDarkMode ? 'text-slate-200' : 'text-slate-700'}`}>Garbage / Sanitation</div>
                        <div className="text-[9px] font-semibold text-slate-400 mt-0.5">20% (1 report)</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Chart: Estimated Resolution Timeframe Rate */}
              <div className={`p-6 border rounded-2xl flex flex-col justify-between ${
                isDarkMode ? 'bg-[#090a0f] border-[#1c1d24]' : 'bg-white border-slate-200 shadow-md'
              }`}>
                <div className="border-b border-slate-800/40 pb-3 mb-4 flex justify-between items-center">
                  <h3 className={`text-xs font-black uppercase tracking-wider ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>ESTIMATED RESOLUTION TIMEFRAME RATE</h3>
                  <span className="text-[9px] font-bold text-slate-400">BY SEVERITY LAYER</span>
                </div>

                {/* Custom bar chart */}
                <div className="h-44 flex items-end gap-6 sm:gap-10 pt-4 px-2 relative">
                  <div className="absolute inset-0 flex flex-col justify-between pointer-events-none text-[8px] font-mono text-slate-500/80 pr-1">
                    <div className="border-b border-slate-800/30 w-full flex justify-between"><span>2.0</span><span className="h-px bg-slate-800/30 grow ml-2" /></div>
                    <div className="border-b border-slate-800/30 w-full flex justify-between"><span>1.5</span><span className="h-px bg-slate-800/30 grow ml-2" /></div>
                    <div className="border-b border-slate-800/30 w-full flex justify-between"><span>1.0</span><span className="h-px bg-slate-800/30 grow ml-2" /></div>
                    <div className="border-b border-slate-800/30 w-full flex justify-between"><span>0.5</span><span className="h-px bg-slate-800/30 grow ml-2" /></div>
                    <div className="border-b border-slate-800/10 w-full flex justify-between"><span>0</span><span className="h-px bg-slate-800/30 grow ml-2" /></div>
                  </div>

                  <div className="flex-1 flex justify-around items-end h-[90%] z-10">
                    <div className="flex flex-col items-center gap-2 w-10">
                      <div className="w-8 bg-indigo-500/10 border border-dashed border-indigo-500/20 rounded-t-lg transition-all" style={{ height: '5%' }} />
                      <span className="text-[9px] font-bold text-slate-400">Low</span>
                    </div>

                    <div className="flex flex-col items-center gap-2 w-10 group relative">
                      <div className="w-8 bg-indigo-500 rounded-t-lg transition-all shadow-md shadow-indigo-500/10 hover:brightness-110" style={{ height: '50%' }}>
                        <div className="opacity-0 group-hover:opacity-100 absolute -top-8 left-1/2 transform -translate-x-1/2 bg-slate-900 text-slate-100 text-[9px] px-2 py-0.5 rounded border border-slate-800 pointer-events-none font-bold">1</div>
                      </div>
                      <span className="text-[9px] font-bold text-slate-400">Medium</span>
                    </div>

                    <div className="flex flex-col items-center gap-2 w-10 group relative">
                      <div className="w-8 bg-indigo-500 rounded-t-lg transition-all shadow-md shadow-indigo-500/15 hover:brightness-110" style={{ height: '100%' }}>
                        <div className="opacity-0 group-hover:opacity-100 absolute -top-8 left-1/2 transform -translate-x-1/2 bg-slate-900 text-slate-100 text-[9px] px-2 py-0.5 rounded border border-slate-800 pointer-events-none font-bold">2</div>
                      </div>
                      <span className="text-[9px] font-bold text-slate-400">High</span>
                    </div>

                    <div className="flex flex-col items-center gap-2 w-10 group relative">
                      <div className="w-8 bg-indigo-500 rounded-t-lg transition-all shadow-md shadow-indigo-500/15 hover:brightness-110" style={{ height: '100%' }}>
                        <div className="opacity-0 group-hover:opacity-100 absolute -top-8 left-1/2 transform -translate-x-1/2 bg-slate-900 text-slate-100 text-[9px] px-2 py-0.5 rounded border border-slate-800 pointer-events-none font-bold">2</div>
                      </div>
                      <span className="text-[9px] font-bold text-slate-400">Critical</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Row of SLA Table & Citizen Engagement Score */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Department Performance SLA Table */}
              <div className={`lg:col-span-7 p-6 border rounded-2xl flex flex-col justify-between ${
                isDarkMode ? 'bg-[#090a0f] border-[#1c1d24]' : 'bg-white border-slate-200 shadow-md'
              }`}>
                <div>
                  <div className="border-b border-slate-800/40 pb-3 mb-4">
                    <h3 className={`text-xs font-black uppercase tracking-wider ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>DEPARTMENT PERFORMANCE SLA</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead>
                        <tr className="text-[9px] uppercase font-black text-slate-400 border-b border-slate-850">
                          <th className="pb-2">SECTOR DEPARTMENT</th>
                          <th className="pb-2">SLA TARGET TIME</th>
                          <th className="pb-2">RESOLUTION RATE</th>
                          <th className="pb-2 text-right">STATUS</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-850/60">
                        <tr>
                          <td className={`py-2.5 font-bold ${isDarkMode ? 'text-slate-200' : 'text-slate-700'}`}>Roads & Infrastructure</td>
                          <td className="py-2.5 text-slate-400">48 Hours</td>
                          <td className="py-2.5 text-slate-400 font-mono">92%</td>
                          <td className="py-2.5 text-right font-bold text-emerald-400">Optimal</td>
                        </tr>
                        <tr>
                          <td className={`py-2.5 font-bold ${isDarkMode ? 'text-slate-200' : 'text-slate-700'}`}>Sanitation & Waste</td>
                          <td className="py-2.5 text-slate-400">24 Hours</td>
                          <td className="py-2.5 text-slate-400 font-mono">88%</td>
                          <td className="py-2.5 text-right font-bold text-emerald-400">Optimal</td>
                        </tr>
                        <tr>
                          <td className={`py-2.5 font-bold ${isDarkMode ? 'text-slate-200' : 'text-slate-700'}`}>Water & Sewerage Board</td>
                          <td className="py-2.5 text-slate-400">12 Hours</td>
                          <td className="py-2.5 text-slate-400 font-mono">76%</td>
                          <td className="py-2.5 text-right font-bold text-amber-400">Delayed</td>
                        </tr>
                        <tr>
                          <td className={`py-2.5 font-bold ${isDarkMode ? 'text-slate-200' : 'text-slate-700'}`}>Electricity Department</td>
                          <td className="py-2.5 text-slate-400">72 Hours</td>
                          <td className="py-2.5 text-slate-400 font-mono">95%</td>
                          <td className="py-2.5 text-right font-bold text-emerald-400">Optimal</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Citizen Engagement Score */}
              <div className={`lg:col-span-5 p-6 border rounded-2xl flex flex-col justify-between ${
                isDarkMode ? 'bg-[#090a0f] border-[#1c1d24]' : 'bg-white border-slate-200 shadow-md'
              }`}>
                <div>
                  <div className="border-b border-slate-800/40 pb-3 mb-4">
                    <h3 className={`text-xs font-black uppercase tracking-wider ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>CITIZEN ENGAGEMENT SCORE</h3>
                  </div>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Citizen Verifications (Upvotes)</span>
                      <span className="text-[11px] font-black text-indigo-400">3 supporting checks</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Discussion Comments count</span>
                      <span className="text-[11px] font-black text-indigo-400">1 posts</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Active Gamification badges</span>
                      <span className="text-[11px] font-black text-indigo-400">11 badges awarded</span>
                    </div>
                    
                    <div className="border-t border-slate-850 pt-3.5 mt-3.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Ward participation rating</span>
                        <span className="text-xs font-black text-emerald-400">Excellent (8.8/10)</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Full-width Card: All Complaints Directory */}
            <div className={`p-6 border rounded-2xl space-y-4 ${
              isDarkMode ? 'bg-[#090a0f] border-[#1c1d24]' : 'bg-white border-slate-200 shadow-md'
            }`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800/40 pb-4">
                <div>
                  <h3 className={`text-sm font-black uppercase tracking-wider ${isDarkMode ? 'text-slate-100' : 'text-slate-900'}`}>ALL COMPLAINTS DIRECTORY</h3>
                  <p className="text-[10px] text-slate-400 mt-0.5">Comprehensive audit ledger of civilian and municipal logged records</p>
                </div>
                {/* Search Complaints Input */}
                <div className="relative max-w-xs w-full">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-500 pointer-events-none">
                    <Search className="w-4 h-4" />
                  </span>
                  <input
                    type="text"
                    placeholder="Search complaints directory..."
                    value={directorySearch}
                    onChange={(e) => setDirectorySearch(e.target.value)}
                    className={`w-full text-xs font-semibold pl-9 pr-3.5 py-2 rounded-xl border outline-none ${
                      isDarkMode 
                        ? 'bg-slate-950/50 border-slate-800 text-slate-300 placeholder-slate-500' 
                        : 'bg-slate-50 border-slate-200 text-slate-800 placeholder-slate-400 focus:border-teal-500 shadow-sm'
                    }`}
                  />
                </div>
              </div>

              {/* Complaints Directory Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-[9px] uppercase font-black text-slate-400 border-b border-slate-850 tracking-widest">
                      <th className="pb-2 pl-2">FILER</th>
                      <th className="pb-2">TITLE</th>
                      <th className="pb-2">CATEGORY</th>
                      <th className="pb-2">SEVERITY</th>
                      <th className="pb-2">STATUS</th>
                      <th className="pb-2 text-right pr-2">ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-850/60">
                    {(() => {
                      const filteredDirectory = reports.filter(rep => 
                        rep.title.toLowerCase().includes(directorySearch.toLowerCase()) ||
                        rep.category.toLowerCase().includes(directorySearch.toLowerCase()) ||
                        rep.reporterName.toLowerCase().includes(directorySearch.toLowerCase())
                      );

                      if (filteredDirectory.length === 0) {
                        return (
                          <tr>
                            <td colSpan={6} className="text-center py-8 text-slate-500 text-xs font-semibold">
                              No matching complaints found inside the directory.
                            </td>
                          </tr>
                        );
                      }

                      return filteredDirectory.map((rep) => (
                        <tr key={rep.id} className="hover:bg-slate-950/20 transition-all">
                          {/* Filer Profile */}
                          <td className="py-3 pl-2 flex items-center gap-2">
                            <img 
                              src={rep.reporterAvatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=120'} 
                              className={`w-6 h-6 rounded-full border ${isDarkMode ? 'border-slate-800' : 'border-slate-200'}`} 
                              alt={rep.reporterName}
                            />
                            <span className={`font-bold text-[11px] ${isDarkMode ? 'text-slate-300' : 'text-slate-700'}`}>{rep.reporterName}</span>
                          </td>

                          {/* Title (Interactive) */}
                          <td className="py-3 max-w-[200px]">
                            <button
                              onClick={() => {
                                setSelectedReport(rep);
                                setIsAuditModalOpen(true);
                              }}
                              className="font-bold text-indigo-400 text-left hover:underline truncate block"
                            >
                              {rep.title}
                            </button>
                          </td>

                          {/* Category */}
                          <td className="py-3 text-[11px] text-slate-400 font-medium">
                            {rep.category}
                          </td>

                          {/* Severity badge */}
                          <td className="py-3">
                            <span className={`text-[8px] font-extrabold px-1.5 py-0.5 rounded uppercase border ${
                              rep.severity === 'Critical'
                                ? 'bg-rose-500/15 border-rose-500/20 text-rose-400'
                                : rep.severity === 'High'
                                  ? 'bg-orange-500/15 border-orange-500/20 text-orange-400'
                                  : 'bg-amber-500/15 border-amber-500/20 text-amber-400'
                            }`}>
                              {rep.severity}
                            </span>
                          </td>

                          {/* Status Badge */}
                          <td className="py-3">
                            <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border uppercase tracking-wider ${
                              rep.status === 'Resolved'
                                ? 'bg-emerald-500/15 border-emerald-500/25 text-emerald-400'
                                : rep.status === 'In Progress'
                                  ? 'bg-blue-500/15 border-blue-500/25 text-blue-400'
                                  : rep.status === 'Reported'
                                    ? 'bg-slate-500/15 border-slate-500/25 text-slate-400'
                                    : 'bg-amber-500/15 border-amber-500/25 text-amber-400'
                            }`}>
                              {rep.status === 'Reported' ? 'Submitted' : rep.status}
                            </span>
                          </td>

                          {/* Action Button */}
                          <td className="py-3 text-right pr-2">
                            <button
                              onClick={() => {
                                setSelectedReport(rep);
                                setIsAuditModalOpen(true);
                              }}
                              className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-[10px] uppercase tracking-wider cursor-pointer transition-all shadow-sm"
                            >
                              Audit
                            </button>
                          </td>
                        </tr>
                      ));
                    })()}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Audit Modal Overlay Popup Drawer */}
            {isAuditModalOpen && (
              <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                <div className={`max-w-xl w-full p-6 border rounded-2xl space-y-6 max-h-[90vh] overflow-y-auto relative ${
                  isDarkMode ? 'bg-[#090a0f] border-[#1c1d24]' : 'bg-white border-slate-200 shadow-2xl'
                }`}>
                  {/* Close Button */}
                  <button
                    onClick={() => setIsAuditModalOpen(false)}
                    className="absolute top-4 right-4 p-1.5 rounded-lg border border-slate-800 text-slate-400 hover:text-slate-200 cursor-pointer hover:bg-slate-900 transition-all"
                  >
                    <X className="w-4.5 h-4.5" />
                  </button>

                  {(() => {
                    const activeReport = selectedReport || reports[0];
                    if (!activeReport) return null;

                    return (
                      <div className="space-y-5">
                        <div className="flex items-center justify-between border-b border-slate-800/40 pb-3">
                          <div>
                            <span className="text-xs font-black font-mono text-indigo-400">{activeReport.id}</span>
                            <h3 className="text-sm font-black uppercase text-slate-400 tracking-wider mt-0.5">SELECTED ISSUE AUDITOR & DISPATCH CONTROL</h3>
                          </div>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase tracking-wider ${
                            activeReport.status === 'Resolved'
                              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                              : activeReport.status === 'In Progress'
                                ? 'bg-blue-500/10 border-blue-500/20 text-blue-400'
                                : 'bg-amber-500/10 border-amber-500/20 text-amber-400'
                          }`}>
                            {activeReport.status === 'Reported' ? 'Submitted' : activeReport.status}
                          </span>
                        </div>

                        {/* Image preview */}
                        {activeReport.imageUrl ? (
                          <img 
                            src={activeReport.imageUrl} 
                            alt={activeReport.title}
                            className={`w-full h-44 object-cover rounded-xl border shadow-md ${isDarkMode ? 'border-slate-800' : 'border-slate-200'}`}
                          />
                        ) : (
                          <div className={`w-full h-32 rounded-xl flex flex-col items-center justify-center border border-dashed text-slate-500 ${isDarkMode ? 'bg-slate-950/50 border-slate-800/80' : 'bg-slate-50 border-slate-200'}`}>
                            <Camera className="w-6 h-6 mb-1.5" />
                            <span className="text-[10px]">No image attached</span>
                          </div>
                        )}

                        <div>
                          <h4 className={`text-sm font-black ${isDarkMode ? 'text-slate-100' : 'text-slate-950'}`}>{activeReport.title}</h4>
                          <p className="text-xs text-slate-400 leading-relaxed mt-2">{activeReport.description}</p>
                          <div className="flex items-center gap-1.5 mt-3 text-[10px] text-slate-400">
                            <MapPin className="w-3.5 h-3.5 text-indigo-400" />
                            <span className="font-semibold">{activeReport.locationName}</span>
                          </div>
                        </div>

                        {/* AI reasoning box */}
                        <div className={`p-4 rounded-xl border flex gap-3 ${
                          isDarkMode ? 'bg-indigo-950/10 border-indigo-500/20' : 'bg-indigo-50 border-indigo-100 shadow-sm'
                        }`}>
                          <Brain className="w-5 h-5 text-indigo-400 shrink-0" />
                          <div className="text-left">
                            <h5 className="text-[10px] uppercase font-black text-indigo-400 tracking-wider">Computer Vision Analysis</h5>
                            <p className={`text-[10px] leading-relaxed mt-1 ${isDarkMode ? 'text-slate-300' : 'text-indigo-950 font-medium'}`}>{activeReport.aiReasoning}</p>
                          </div>
                        </div>

                        {/* Controls Form */}
                        <div className="space-y-4 pt-4 border-t border-slate-800/40">
                          <h4 className="text-xs font-black uppercase tracking-wider text-indigo-400">Dispatch & Audit Controls</h4>
                          
                          {/* Status buttons */}
                          <div>
                            <label className="block text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Work Progress Status</label>
                            <div className="grid grid-cols-5 gap-1.5">
                              {['Reported', 'Verified', 'Scheduled', 'In Progress', 'Resolved'].map((st) => (
                                <button
                                  key={st}
                                  type="button"
                                  onClick={() => setOfficerStatus(st)}
                                  className={`py-1.5 rounded-lg text-[9px] font-bold border transition-all cursor-pointer ${
                                    officerStatus === st
                                      ? 'bg-indigo-600 border-indigo-500 text-white shadow'
                                      : isDarkMode 
                                        ? 'bg-slate-950/40 border-slate-800 text-slate-400 hover:text-slate-300 hover:bg-slate-900/40'
                                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                                  }`}
                                >
                                  {st === 'Reported' ? 'Submitted' : st}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-4">
                            {/* Severity */}
                            <div>
                              <label className="block text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Hazard Severity</label>
                              <select
                                value={officerSeverity}
                                onChange={(e) => setOfficerSeverity(e.target.value)}
                                className={`w-full text-xs font-bold px-3 py-2 rounded-xl border outline-none focus:border-indigo-500 transition-all ${
                                  isDarkMode 
                                    ? 'bg-slate-950/50 border-slate-800 text-slate-300' 
                                    : 'bg-slate-50 border-slate-200 text-slate-800'
                                }`}
                              >
                                <option value="Low" className={isDarkMode ? 'bg-slate-900 text-white' : 'bg-white text-slate-800'}>Low Priority</option>
                                <option value="Medium" className={isDarkMode ? 'bg-slate-900 text-white' : 'bg-white text-slate-800'}>Medium Priority</option>
                                <option value="High" className={isDarkMode ? 'bg-slate-900 text-white' : 'bg-white text-slate-800'}>High Severity</option>
                                <option value="Critical" className={isDarkMode ? 'bg-slate-900 text-white' : 'bg-white text-slate-800'}>Critical (SLA 12h)</option>
                              </select>
                            </div>

                            {/* Department */}
                            <div>
                              <label className="block text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Responsible Unit</label>
                              <select
                                value={officerDept}
                                onChange={(e) => setOfficerDept(e.target.value)}
                                className={`w-full text-xs font-bold px-3 py-2 rounded-xl border outline-none focus:border-indigo-500 transition-all ${
                                  isDarkMode 
                                    ? 'bg-slate-950/50 border-slate-800 text-slate-300' 
                                    : 'bg-slate-50 border-slate-200 text-slate-800'
                                }`}
                              >
                                <option value="Bureau of Street Repair & Maintenance" className={isDarkMode ? 'bg-slate-900 text-white' : 'bg-white text-slate-800'}>Street Repair Unit</option>
                                <option value="Municipal Water & Sanitation Board" className={isDarkMode ? 'bg-slate-900 text-white' : 'bg-white text-slate-800'}>Water & Sanitation</option>
                                <option value="Department of Transportation (Streetlighting Division)" className={isDarkMode ? 'bg-slate-900 text-white' : 'bg-white text-slate-800'}>Streetlighting</option>
                                <option value="City Environmental Services Department" className={isDarkMode ? 'bg-slate-900 text-white' : 'bg-white text-slate-800'}>Environmental Services</option>
                                <option value="Department of Public Works" className={isDarkMode ? 'bg-slate-900 text-white' : 'bg-white text-slate-800'}>Public Works Bureau</option>
                              </select>
                            </div>
                          </div>
                        </div>

                        {/* Dispatch Save Button */}
                        <div className="pt-4 border-t border-slate-800/40 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await handleUpdateReportOfficer(activeReport.id);
                              setIsAuditModalOpen(false);
                            }}
                            disabled={isUpdatingReport}
                            className={`flex-1 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-md transition-all ${
                              isUpdatingReport ? 'opacity-50' : ''
                            }`}
                          >
                            <Save className="w-4 h-4" />
                            {isUpdatingReport ? 'Dispatching...' : 'Save Audit & Dispatch Crews'}
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

          </div>
        )}

        {/* ======================================= */}
        {/* TAB: PROFILE VIEW */}
        {/* ======================================= */}
        {currentTab === 'profile' && (
          <div className="max-w-4xl mx-auto space-y-6">
            <div>
              <h2 className={`text-2xl font-black tracking-tight flex items-center gap-2 ${isDarkMode ? 'text-slate-100' : 'text-slate-900'}`}>
                Your Hero Profile <Shield className="w-5.5 h-5.5 text-indigo-400" />
              </h2>
              <p className="text-xs text-slate-400 mt-1">Manage credentials, review achievements, track level progress and unlocked badges.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
              
              {/* Profile Card Left (5 cols) */}
              <div className={`md:col-span-5 p-6 border rounded-2xl flex flex-col justify-between items-center text-center ${
                isDarkMode ? 'bg-[#090a0f] border-[#1c1d24]' : 'bg-white border-slate-200 shadow-lg'
              }`}>
                <div className="space-y-4 py-4 w-full">
                  <div className="relative w-24 h-24 mx-auto">
                    <img 
                      src={userProfile?.avatar} 
                      alt="Avatar" 
                      className="w-full h-full rounded-full object-cover border-4 border-indigo-500/20"
                    />
                    <div className="absolute bottom-0 right-0 bg-indigo-600 text-white text-xs font-black p-1.5 rounded-full border border-indigo-400 leading-none shadow">
                      L{userProfile?.level}
                    </div>
                  </div>

                  <div>
                    <h3 className={`text-lg font-black ${isDarkMode ? 'text-slate-100' : 'text-slate-900'}`}>{userProfile?.name}</h3>
                    <p className="text-xs text-slate-400 mt-0.5">{userProfile?.email}</p>
                  </div>

                  <span className="inline-block text-[10px] font-extrabold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-3 py-1 rounded-full uppercase tracking-wider">
                    {userProfile?.role === 'citizen' ? 'Citizen Account' : 'Officer Account'}
                  </span>
                </div>

                <div className="w-full grid grid-cols-2 gap-4 border-t border-slate-500/10 pt-6 mt-4 text-center">
                  <div className={`p-3 rounded-xl border ${isDarkMode ? 'bg-slate-950/40 border-slate-850' : 'bg-slate-50 border-slate-150'}`}>
                    <span className="text-[9px] text-slate-400 uppercase font-black block">Current Level</span>
                    <span className={`text-xl font-black mt-0.5 inline-block ${isDarkMode ? 'text-slate-100' : 'text-slate-800'}`}>{userProfile?.level}</span>
                  </div>
                  <div className={`p-3 rounded-xl border ${isDarkMode ? 'bg-slate-950/40 border-slate-850' : 'bg-slate-50 border-slate-150'}`}>
                    <span className="text-[9px] text-slate-400 uppercase font-black block">Total Points</span>
                    <span className="text-xl font-black text-indigo-400 mt-0.5 inline-block">{userProfile?.points}</span>
                  </div>
                </div>
              </div>

              {/* Badges Right (7 cols) */}
              <div className={`md:col-span-7 p-6 border rounded-2xl flex flex-col justify-between ${
                isDarkMode ? 'bg-[#090a0f] border-[#1c1d24]' : 'bg-white border-slate-200 shadow-lg'
              }`}>
                <div>
                  <div className="flex items-center gap-1.5 border-b border-slate-500/10 pb-3 mb-4">
                    <Award className="w-4.5 h-4.5 text-indigo-400" />
                    <h3 className={`text-sm font-black uppercase ${isDarkMode ? 'text-slate-100' : 'text-slate-900'}`}>Collected Hero Badges ({userProfile?.badges.length})</h3>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    {userProfile?.badges.map((badge, idx) => (
                      <div key={idx} className={`p-3.5 border rounded-xl flex items-center gap-3 ${
                        isDarkMode ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50 border-slate-150 shadow-sm'
                      }`}>
                        <div className="w-10 h-10 rounded-full bg-amber-400/10 flex items-center justify-center border border-amber-500/20 text-xl shrink-0">
                          🛡️
                        </div>
                        <div className="text-left">
                          <h4 className={`text-xs font-black leading-none ${isDarkMode ? 'text-slate-100' : 'text-slate-800'}`}>{badge}</h4>
                          <span className="text-[9px] text-emerald-400 font-bold uppercase mt-1 inline-block">Claimed G-1</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="text-[10px] text-slate-400 pt-6 border-t border-slate-500/5 mt-4 flex items-center gap-1.5 justify-center leading-relaxed">
                  <Info className="w-4 h-4 text-indigo-400" />
                  Claim special municipal privileges or certifications based on active rank score.
                </div>
              </div>

            </div>
          </div>
        )}

      </main>

      {/* ======================================= */}
      {/* FLOATING AI COMPANION CHATBOT */}
      {/* ======================================= */}
      <div className="fixed bottom-6 right-6 z-40">
        
        {/* Toggle Chat button */}
        {!isChatOpen && (
          <button 
            onClick={() => setIsChatOpen(true)}
            className="w-14 h-14 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full flex items-center justify-center shadow-xl shadow-indigo-900/30 transition-all transform active:scale-95 z-50 hover:rotate-6 border border-indigo-400/20"
            title="Chat with CivicSphere AI Companion"
          >
            <MessageSquare className="w-6 h-6 animate-pulse" />
          </button>
        )}

        {/* Chat Window Panel */}
        {isChatOpen && (
          <div className={`w-[360px] max-w-[calc(100vw-32px)] h-[500px] border rounded-2xl flex flex-col justify-between shadow-2xl animate-fade-in z-50 overflow-hidden ${
            isDarkMode ? 'bg-[#0f172a] border-slate-800 shadow-slate-950/60' : 'bg-white border-slate-200 shadow-2xl text-slate-800'
          }`}>
            
            {/* Header */}
            <div className={`p-4 flex items-center justify-between border-b ${
              isDarkMode ? 'bg-indigo-600 text-white border-indigo-500/20' : 'bg-teal-600 text-white border-teal-500/20'
            }`}>
              <div className="flex items-center gap-2.5">
                <Brain className="w-5 h-5 text-white animate-bounce" />
                <div>
                  <h3 className="text-xs font-black tracking-tight leading-none">CivicSphere AI Helper</h3>
                  <span className="text-[8px] text-white/80 font-bold uppercase mt-1 inline-block">Online & Ready</span>
                </div>
              </div>
              <button 
                onClick={() => setIsChatOpen(false)}
                className="text-white/80 hover:text-white"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            {/* Message bubble field */}
            <div className={`flex-1 p-4 overflow-y-auto space-y-3 flex flex-col ${
              isDarkMode ? 'bg-slate-950/40' : 'bg-slate-50'
            }`}>
              {chatMessages.map((msg) => (
                <div 
                  key={msg.id} 
                  className={`max-w-[85%] p-3 rounded-2xl text-xs relative ${
                    msg.sender === 'user' 
                      ? isDarkMode
                        ? 'bg-indigo-600 text-white self-end rounded-tr-none'
                        : 'bg-teal-600 text-white self-end rounded-tr-none'
                      : isDarkMode
                        ? 'bg-slate-900 border border-slate-800 text-slate-300 self-start rounded-tl-none'
                        : 'bg-white border border-slate-200 text-slate-800 self-start rounded-tl-none shadow-sm'
                  }`}
                >
                  <p className="leading-relaxed">{msg.text}</p>
                  <span className="text-[8px] text-slate-500 block text-right mt-1.5">{msg.timestamp}</span>
                </div>
              ))}

              {isChatTyping && (
                <div className={`p-3 rounded-2xl text-xs self-start rounded-tl-none flex items-center gap-1.5 ${
                  isDarkMode ? 'bg-slate-900 border border-slate-850' : 'bg-white border border-slate-200'
                }`}>
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: '0ms' }}></span>
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: '150ms' }}></span>
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: '300ms' }}></span>
                </div>
              )}
            </div>

            {/* Quick preset questions */}
            <div className={`px-4 py-2 border-t border-slate-500/5 space-y-1.5 ${isDarkMode ? 'bg-slate-950/80' : 'bg-slate-100'}`}>
              <span className="text-[9px] uppercase font-bold text-slate-400 flex items-center gap-1">
                <Info className="w-3 h-3 text-indigo-400" /> Quick Questions
              </span>
              <div className="flex flex-wrap gap-1.5 max-h-[75px] overflow-y-auto py-1">
                {[
                  'How to report an issue?',
                  'What are the point rewards?',
                  'How do I unlock badges?',
                  'What does the City Health Score mean?'
                ].map((q) => (
                  <button
                    key={q}
                    onClick={() => handleSendChat(q)}
                    className={`px-2.5 py-1 rounded-full text-[9px] font-semibold border transition-all ${
                      isDarkMode 
                        ? 'bg-slate-900 border-slate-800 hover:bg-slate-800 text-slate-300' 
                        : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700 shadow-sm'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            {/* Text Input area */}
            <div className={`p-3 border-t flex items-center gap-2 ${
              isDarkMode ? 'bg-[#0f172a] border-slate-800' : 'bg-white border-slate-200'
            }`}>
              <input 
                type="text"
                placeholder="Ask about local reports..."
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSendChat()}
                className={`flex-1 px-3 py-2 text-xs rounded-xl outline-none border transition-all ${
                  isDarkMode 
                    ? 'bg-slate-950/80 border-slate-850 text-slate-200 focus:border-indigo-500/45' 
                    : 'bg-slate-50 border-slate-200 text-slate-800 focus:border-teal-500/45'
                }`}
              />
              <button 
                onClick={() => handleSendChat()}
                className={`p-2 rounded-xl text-white transition-colors shrink-0 ${
                  isDarkMode ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-teal-600 hover:bg-teal-700'
                }`}
              >
                <Send className="w-4 h-4" />
              </button>
            </div>

          </div>
        )}

      </div>

    </div>
  );
}
