import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Settings, Layers, Code2, ChevronUp, ChevronDown, EyeOff, Store } from 'lucide-react';

export const DemoSwitcher: React.FC = () => {
  const { currentView, navigateToView, demoBarHidden, setDemoBarHidden } = useApp();
  const [minimized, setMinimized] = useState(false);

  if (demoBarHidden && currentView !== 'admin' && currentView !== 'wp-package') {
    return null;
  }

  return (
    <div className="fixed bottom-4 left-4 z-50" dir="rtl">
      {minimized ? (
        <button
          onClick={() => setMinimized(false)}
          className="flex items-center gap-2 px-3 py-2 bg-slate-900/95 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl shadow-lg border border-slate-700/80 backdrop-blur-md"
          title="تغییر نمای دمو و پیشخوان وردپرس"
        >
          <Settings className="w-3.5 h-3.5 text-amber-400" />
          <span>ابزار پیش‌نمایش</span>
          <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
        </button>
      ) : (
        <div className="bg-slate-900/95 backdrop-blur-md text-white rounded-xl p-1.5 border border-slate-700/80 shadow-xl flex items-center gap-1">
          <span className="px-2 text-[10px] font-bold text-slate-400 hidden sm:inline">پیش‌نمایش:</span>
          <button
            onClick={() => navigateToView('home')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
              currentView !== 'admin' && currentView !== 'wp-package' && currentView !== 'business-portal'
                ? 'bg-teal-600 text-white'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>وب‌سایت عمومی</span>
          </button>

          <button
            onClick={() => navigateToView('business-portal')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
              currentView === 'business-portal'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Store className="w-3.5 h-3.5" />
            <span>پنل کسب‌وکار</span>
          </button>

          <button
            onClick={() => navigateToView('admin')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
              currentView === 'admin'
                ? 'bg-amber-600 text-white'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>CRM و مدیریت</span>
          </button>

          <button
            onClick={() => navigateToView('wp-package')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
              currentView === 'wp-package'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>معماری وردپرس</span>
          </button>

          {currentView !== 'admin' && currentView !== 'wp-package' && (
            <button
              onClick={() => setDemoBarHidden(true)}
              className="p-1.5 text-slate-400 hover:text-amber-300 rounded-lg"
              title="مخفی‌سازی کامل نوار پیش‌نمایش (بازگردانی با Ctrl+Shift+D)"
            >
              <EyeOff className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            onClick={() => setMinimized(true)}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg"
            title="جمع کردن نوار ابزار"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
