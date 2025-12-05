
import React, { useState, useEffect, useMemo } from 'react';
import { Dashboard } from './components/Dashboard';
import { parseFile } from './services/dataService';
import { logLocationToSheet, getCurrentLocation, startNativeLocationService, requestNativePermissions, isNativeApp, shareFileNative, requestStoragePermission } from './services/trackingService';
import { DseSelect } from './components/DseSelect';
import { CustomerList } from './components/CustomerList';
import { InvoiceList } from './components/InvoiceList';
import { DueTodaySummary } from './components/DueTodaySummary';
import { DueTodayList } from './components/DueTodayList';
import { ComingDueSummary } from './components/ComingDueSummary';
import { ComingDueList } from './components/ComingDueList';
import { CalendarWidget } from './components/CalendarWidget';
import { PortfolioSummary } from './components/PortfolioSummary';
import { Invoice } from './types';
import { LayoutDashboard, FileSpreadsheet, UploadCloud, ChevronLeft, Home, X, Sun, Moon, Calendar as CalendarIcon, BarChart3, Download, Building2, MapPin } from 'lucide-react';

export const App: React.FC = () => {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showSplash, setShowSplash] = useState(true);
  const [showUpload, setShowUpload] = useState(true);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [locationDebug, setLocationDebug] = useState<string>('Initializing location...');
  
  // Navigation State
  const [currentScreen, setCurrentScreen] = useState<'home' | 'dashboard' | 'customerList' | 'invoiceList' | 'dueTodayList' | 'comingDueList'>('home');
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [isDashboardOpen, setIsDashboardOpen] = useState(false);
  
  // Context State
  const [selectedDse, setSelectedDse] = useState<string | null>(null);
  const [selectedCustomer, setSelectedCustomer] = useState<string | null>(null);

  // Helper for Haptics
  const vibrate = () => {
    if (navigator.vibrate) {
      navigator.vibrate(10); // Light tap
    }
  };

  const initLocationLog = async (trigger: string = 'App Open') => {
    // If native app, ensure service is started first
    if (isNativeApp()) {
        try {
            const permResult = requestNativePermissions();
            if (permResult === 'success') {
                startNativeLocationService();
                console.log("Native Service Init Signal Sent");
            }
        } catch (e) {
            console.error("Native init failed", e);
        }
    }

    try {
        const coords = await getCurrentLocation();
        setLocationDebug(`Lat: ${coords.lat.toFixed(4)}, Lng: ${coords.lng.toFixed(4)}`);
        
        await logLocationToSheet({
            lat: coords.lat,
            lng: coords.lng,
            dse: trigger
        });
    } catch (e) {
        // Handle error and fallback
        const msg = e instanceof Error ? e.message : String(e);
        console.log("Web location failed.", msg);
        
        // Only alert if we aren't in native mode (native mode runs silently in background)
        if (!isNativeApp()) {
            console.warn("GPS failed in web mode: " + msg);
        }
        
        // Log failure to sheet so we know the app is active but GPS failed
        await logLocationToSheet({
            lat: 0,
            lng: 0,
            dse: `${trigger} - LOC_FAIL: ${msg}`
        });
    }
  };

  // Restore session data on mount
  useEffect(() => {
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
       setIsDarkMode(true);
    }

    // Try to restore invoices from storage (APK Persistence)
    try {
        const savedData = localStorage.getItem('sabari_ar_invoices');
        if (savedData) {
            const parsed = JSON.parse(savedData);
            if (Array.isArray(parsed) && parsed.length > 0) {
                setInvoices(parsed);
                setShowUpload(false);
                console.log("Restored invoices from storage");
            }
        }
    } catch (e) {
        console.error("Failed to restore data", e);
        localStorage.removeItem('sabari_ar_invoices');
    }

    setIsLoading(false);
    
    // Auto-start tracking on app load
    initLocationLog('App Init');

    const timer = setTimeout(() => {
      setShowSplash(false);
    }, 3000);
    
    window.history.replaceState({ screen: 'home' }, '');
    
    return () => clearTimeout(timer);
  }, []);

  // Persist invoices when they change
  useEffect(() => {
    if (invoices.length > 0) {
        try {
            // We strip raw data if it gets too large, but typically modern phones handle 5MB localStorage fine.
            // If it fails, we catch it silently.
            localStorage.setItem('sabari_ar_invoices', JSON.stringify(invoices));
        } catch (e) {
            console.warn("Failed to persist data (likely quota exceeded)", e);
        }
    }
  }, [invoices]);

  // Handle Back Button Navigation
  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      const state = event.state || { screen: 'home' };

      setIsDashboardOpen(state.modal === 'dashboard');
      setIsCalendarOpen(state.modal === 'calendar');

      if (state.screen) {
          setCurrentScreen(state.screen);
          
          if (state.screen === 'home') {
              setSelectedDse(null);
              setSelectedCustomer(null);
          } else if (state.screen === 'customerList') {
              setSelectedCustomer(null);
              if (state.dse) setSelectedDse(state.dse);
          } else if (state.screen === 'invoiceList') {
              if (state.customer) setSelectedCustomer(state.customer);
              if (state.dse) setSelectedDse(state.dse);
          }
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateToScreen = (screen: typeof currentScreen, params: { dse?: string | null, customer?: string | null } = {}) => {
      vibrate();
      const newState = { screen, ...params };
      window.history.pushState(newState, '');
      
      setCurrentScreen(screen);
      if (params.dse !== undefined) setSelectedDse(params.dse);
      if (params.customer !== undefined) setSelectedCustomer(params.customer);
  };

  const openModal = (modalName: 'dashboard' | 'calendar') => {
      vibrate();
      window.history.pushState({ 
          screen: currentScreen, 
          modal: modalName, 
          dse: selectedDse, 
          customer: selectedCustomer 
      }, '');
      
      if (modalName === 'dashboard') setIsDashboardOpen(true);
      if (modalName === 'calendar') setIsCalendarOpen(true);
  };

  const closeModal = () => {
      vibrate();
      window.history.back();
  };

  const goBack = () => {
    vibrate();
    window.history.back();
  };

  const uniqueDses = useMemo(() => {
    const dseSet = new Set<string>();
    invoices.forEach(inv => {
      if (inv.dse && inv.dse.trim() !== '') {
        dseSet.add(inv.dse);
      }
    });
    return Array.from(dseSet).sort();
  }, [invoices]);

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      vibrate();
      setIsLoading(true);
      const file = event.target.files[0];
      try {
        const newData = await parseFile(file);
        setInvoices(newData);
        setSelectedDse(null); 
        setSelectedCustomer(null);
        setShowUpload(false);
        
        // Auto-log location after upload with DSE context
        const dses = Array.from(new Set(newData.map(i => i.dse).filter(Boolean)));
        const triggerName = dses.length === 1 ? (dses[0] || 'Single DSE User') : 'Multi DSE File Uploaded';
        
        initLocationLog(triggerName);

      } catch (error) {
        console.error("Upload failed", error);
        const msg = error instanceof Error ? error.message : String(error);
        alert(`Failed to parse file: ${msg}`);
      } finally {
        setIsLoading(false);
      }
    }
  };

  const downloadTemplate = () => {
    vibrate();
    const headers = ['Current DSE', 'Retailer Name', 'Invoice No', 'Ar Days', 'Net Amount'];
    const sampleRow = ['John Doe', 'Sample Store', 'INV-1001', '45', '15000'];
    const rawCsv = headers.join(",") + "\n" + sampleRow.join(",");
    
    if (isNativeApp()) {
        try {
            requestStoragePermission();
            const base64 = btoa(rawCsv);
            const res = shareFileNative(base64, 'ar_template.csv', 'text/csv');
            if (res !== 'success') {
                console.warn("Native share failed");
                alert("Failed to share template. Please check app permissions.");
            }
        } catch (e) {
            console.error("Native download error", e);
            alert("Error downloading template in native mode.");
        }
    } else {
        const csvContent = "data:text/csv;charset=utf-8," + rawCsv;
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", "ar_template.csv");
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }
  };

  const filteredInvoices = useMemo(() => {
    let filtered = invoices;
    if (selectedDse) {
      filtered = filtered.filter(i => i.dse === selectedDse);
    }
    return filtered;
  }, [invoices, selectedDse]);

  const customerInvoices = useMemo(() => {
     if (!selectedCustomer) return [];
     return invoices.filter(i => i.customerName === selectedCustomer);
  }, [invoices, selectedCustomer]);

  const navigateToDse = (dse: string) => {
    initLocationLog(dse);
    navigateToScreen('customerList', { dse });
  };

  const navigateToCustomer = (customer: string) => {
    navigateToScreen('invoiceList', { customer });
  };

  const getTitle = () => {
    switch(currentScreen) {
      case 'dashboard': return 'Financial Overview';
      case 'invoiceList': return 'Invoice Details';
      case 'customerList': return selectedDse || 'Customer Accounts';
      case 'dueTodayList': return 'Daily Collections';
      case 'comingDueList': return 'Upcoming Dues';
      default: return 'AR Management System';
    }
  };

  if (showSplash) {
    return (
      <div className="fixed inset-0 bg-[#050B14] flex flex-col items-center justify-center z-50">
        <div className="flex flex-col items-start relative pl-6">
            <div className="absolute left-0 top-1 bottom-1 w-1.5 bg-blue-600 rounded-full"></div>
            <h1 className="text-3xl font-bold text-white tracking-tight leading-none font-sans">
              SABARI RETAIL INDIA
            </h1>
            <p className="text-[10px] font-bold text-slate-500 tracking-[0.3em] mt-2 uppercase">
              Private Limited
            </p>
        </div>
        <div className="flex gap-2 mt-16">
            <div className="w-1.5 h-1.5 bg-blue-600 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
            <div className="w-1.5 h-1.5 bg-blue-600 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
            <div className="w-1.5 h-1.5 bg-blue-600 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
        </div>
        <div className="absolute bottom-12 text-[10px] text-slate-700 font-bold tracking-widest uppercase font-mono">
            © 2025 AR Systems
        </div>
      </div>
    );
  }

  return (
    <div className={isDarkMode ? 'dark' : ''}>
      <div className="flex h-screen bg-slate-50 dark:bg-slate-950 overflow-hidden transition-colors duration-200 font-sans selection:bg-indigo-500 selection:text-white">
        <main className="flex-1 flex flex-col w-full h-full relative">
          
          {/* Header */}
          <header className="glass z-20 sticky top-0 flex-shrink-0 border-b border-slate-200/50 dark:border-slate-800/50 pt-safe transition-all duration-300">
            <div className="px-4 h-14 flex items-center justify-between">
              <div className="flex items-center gap-3">
                {(currentScreen !== 'home' && currentScreen !== 'dashboard') ? (
                  <button 
                    onClick={goBack}
                    className="p-1.5 -ml-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors group border border-transparent hover:border-slate-200 dark:hover:border-slate-700"
                  >
                    <ChevronLeft className="w-5 h-5 text-slate-500 group-hover:text-slate-800 dark:text-slate-400 dark:group-hover:text-white transition-colors" />
                  </button>
                ) : (
                  <div className="p-1.5 -ml-2 rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900">
                      <Building2 className="w-4 h-4" />
                  </div>
                )}
                <h2 className="text-sm font-bold text-slate-900 dark:text-white tracking-wide uppercase">{getTitle()}</h2>
              </div>
              <div className="flex items-center gap-2">
                  {invoices.length > 0 && (
                      <button 
                        onClick={() => openModal('calendar')}
                        className="p-2 rounded-md hover:bg-indigo-50 dark:hover:bg-indigo-900/20 text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 transition-colors"
                        title="Open Calendar"
                      >
                        <CalendarIcon className="w-5 h-5" />
                      </button>
                  )}
                  <button 
                    onClick={() => {
                        vibrate();
                        setIsDarkMode(!isDarkMode);
                    }}
                    className="p-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition-colors"
                  >
                    {isDarkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
                  </button>
              </div>
            </div>
            
          </header>

          <div className="flex-1 overflow-y-auto overflow-x-hidden no-scrollbar p-3 scroll-smooth pb-24">
            {isLoading ? (
              <div className="flex flex-col items-center justify-center h-full text-slate-400">
                <div className="relative">
                   <div className="w-10 h-10 border-4 border-indigo-100 dark:border-indigo-900 rounded-full"></div>
                   <div className="absolute top-0 left-0 w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
                </div>
                <p className="mt-4 text-xs font-bold tracking-widest uppercase text-indigo-600 dark:text-indigo-400">Loading...</p>
              </div>
            ) : (
              <>
                {currentScreen === 'home' && (
                  <div className="space-y-3 animate-slide-up max-w-4xl mx-auto">
                    
                    {showUpload && (
                      <div className="bg-white dark:bg-slate-900 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 shadow-sm p-4 relative overflow-hidden group">
                        <div className="absolute top-0 right-0 p-2">
                            <button 
                              onClick={() => setShowUpload(false)}
                              className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <div className="flex flex-col items-center justify-center text-center">
                            <div className="w-10 h-10 bg-indigo-50 dark:bg-indigo-900/30 rounded-lg flex items-center justify-center mb-2">
                                <UploadCloud className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                            </div>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Import Data</h3>
                            <div className="flex gap-2 mt-3">
                                <label className="cursor-pointer">
                                      <span className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-md shadow-sm transition-all inline-block">
                                        Select File
                                      </span>
                                      <input type="file" className="hidden" accept=".xlsx,.xls,.csv" onChange={handleFileUpload} />
                                </label>
                                <button 
                                    onClick={downloadTemplate}
                                    className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 text-xs font-bold rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 transition-all flex items-center gap-1"
                                >
                                    <Download className="w-3 h-3" />
                                    Template
                                </button>
                            </div>
                        </div>
                      </div>
                    )}

                    {invoices.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <DueTodaySummary 
                            invoices={invoices} 
                            onViewDetails={() => navigateToScreen('dueTodayList')} 
                          />
                          <ComingDueSummary 
                            invoices={invoices} 
                            onViewDetails={() => navigateToScreen('comingDueList')} 
                          />
                      </div>
                    )}

                    {invoices.length > 0 && uniqueDses.length === 1 && (
                        <PortfolioSummary 
                           dse={uniqueDses[0]}
                           invoices={invoices}
                           onViewDetails={() => {
                               navigateToScreen('customerList', { dse: uniqueDses[0] });
                           }}
                        />
                    )}

                    {invoices.length > 0 && uniqueDses.length > 1 && (
                      <DseSelect invoices={invoices} onSelected={navigateToDse} />
                    )}

                    {invoices.length === 0 && !showUpload && (
                        <div className="flex flex-col items-center justify-center py-12 text-center">
                            <div className="w-16 h-16 bg-slate-100 dark:bg-slate-900 rounded-full flex items-center justify-center mb-3">
                               <FileSpreadsheet className="w-6 h-6 text-slate-400 dark:text-slate-600" />
                            </div>
                            <p className="text-slate-600 dark:text-slate-400 text-sm font-medium mb-3">No active dataset.</p>
                            <button 
                              onClick={() => {
                                  vibrate();
                                  setShowUpload(true);
                              }}
                              className="text-indigo-600 dark:text-indigo-400 text-xs font-bold hover:underline uppercase tracking-wide"
                            >
                                Import New File
                            </button>
                        </div>
                    )}

                  </div>
                )}

                {currentScreen === 'dashboard' && (
                  <div className="animate-slide-up max-w-4xl mx-auto">
                    <Dashboard invoices={invoices} />
                  </div>
                )}

                {currentScreen === 'customerList' && selectedDse && (
                  <div className="animate-slide-up max-w-4xl mx-auto">
                    <CustomerList 
                      dse={selectedDse} 
                      invoices={filteredInvoices} 
                      onNavigateToInvoices={navigateToCustomer}
                      onBack={goBack} 
                    />
                  </div>
                )}

                {currentScreen === 'invoiceList' && selectedCustomer && (
                  <div className="animate-slide-up max-w-4xl mx-auto">
                    <InvoiceList 
                      customerName={selectedCustomer} 
                      invoices={customerInvoices} 
                      onBack={goBack} 
                    />
                  </div>
                )}

                {currentScreen === 'dueTodayList' && (
                    <div className="animate-slide-up max-w-4xl mx-auto">
                        <DueTodayList invoices={invoices} onBack={goBack} />
                    </div>
                )}

                {currentScreen === 'comingDueList' && (
                    <div className="animate-slide-up max-w-4xl mx-auto">
                        <ComingDueList invoices={invoices} onBack={goBack} />
                    </div>
                )}

              </>
            )}
          </div>

          {/* Bottom Navigation with Safe Area padding */}
          <nav className="fixed bottom-4 left-4 right-4 z-40 max-w-sm mx-auto pb-safe">
            <div className="glass rounded-xl shadow-lg border border-white/20 dark:border-slate-800 flex justify-around items-center h-14 px-2">
              <button 
                onClick={() => {
                  vibrate();
                  if (currentScreen !== 'home') {
                      navigateToScreen('home', { dse: null, customer: null });
                  }
                }}
                className={`flex flex-col items-center justify-center w-full h-full rounded-lg transition-all duration-200 ${currentScreen === 'home' && !isDashboardOpen ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'}`}
              >
                <Home className={`w-5 h-5 mb-0.5 ${currentScreen === 'home' && !isDashboardOpen ? 'fill-current' : ''}`} />
                <span className="text-[10px] font-bold tracking-wider uppercase">Home</span>
              </button>
              
              <div className="w-px h-6 bg-slate-200 dark:bg-slate-700 mx-2"></div>

              {invoices.length > 0 ? (
                <button 
                  onClick={() => openModal('dashboard')}
                  className={`flex flex-col items-center justify-center w-full h-full rounded-lg transition-all duration-200 ${isDashboardOpen ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'}`}
                >
                  <BarChart3 className={`w-5 h-5 mb-0.5 ${isDashboardOpen ? 'fill-current' : ''}`} />
                  <span className="text-[10px] font-bold tracking-wider uppercase">Performance</span>
                </button>
              ) : (
                <div className="flex flex-col items-center justify-center w-full h-full opacity-30 cursor-not-allowed">
                   <BarChart3 className="w-5 h-5 mb-0.5 text-slate-400" />
                   <span className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">Performance</span>
                </div>
              )}
            </div>
          </nav>

          {/* Calendar Modal Overlay */}
          <CalendarWidget 
              invoices={invoices} 
              isOpen={isCalendarOpen} 
              onClose={closeModal} 
          />

          {/* Dashboard Modal Overlay */}
          {isDashboardOpen && (
            <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 dark:bg-black/80 backdrop-blur-sm animate-in fade-in duration-300">
               <div 
                 className="bg-slate-50 dark:bg-slate-900 w-full sm:max-w-4xl h-[92vh] sm:h-[85vh] rounded-t-2xl sm:rounded-xl shadow-2xl overflow-hidden flex flex-col animate-slide-up border-t border-white/20 dark:border-slate-800 ring-1 ring-black/5"
                 onClick={(e) => e.stopPropagation()}
               >
                  <div className="flex justify-between items-center px-4 py-3 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-100 dark:border-slate-800 flex-shrink-0">
                      <div className="flex items-center gap-2">
                           <div className="p-1.5 bg-indigo-50 dark:bg-indigo-900/30 rounded-md text-indigo-600 dark:text-indigo-400">
                              <LayoutDashboard className="w-4 h-4" />
                           </div>
                           <div>
                              <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wide">Performance Overview</h3>
                           </div>
                      </div>
                      <button 
                          onClick={closeModal}
                          className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                      >
                          <X className="w-5 h-5" />
                      </button>
                  </div>
                  <div className="flex-1 overflow-y-auto no-scrollbar p-3 sm:p-6">
                      <Dashboard invoices={invoices} />
                  </div>
               </div>
            </div>
          )}

        </main>
      </div>
    </div>
  );
};
