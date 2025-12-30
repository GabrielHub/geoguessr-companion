'use client';

import { useState, useEffect } from 'react';
import { MapPin, Settings, X, Key, AlertCircle, User } from 'lucide-react';
import { GameSession } from './components/GameSession';

export default function Home() {
  const [apiKey, setApiKey] = useState<string>('');
  const [partnerName, setPartnerName] = useState<string>('');
  const [showSettings, setShowSettings] = useState(false);
  const [isKeySet, setIsKeySet] = useState(false);

  // Load API key and partner name from localStorage on mount
  useEffect(() => {
    const savedKey = localStorage.getItem('gemini_api_key');
    const savedName = localStorage.getItem('partner_name');
    if (savedKey) {
      setApiKey(savedKey);
      setIsKeySet(true);
    }
    if (savedName) {
      setPartnerName(savedName);
    }
  }, []);

  // Also check for env variable
  useEffect(() => {
    const envKey = process.env.NEXT_PUBLIC_GEMINI_API_KEY;
    if (envKey && !apiKey) {
      setApiKey(envKey);
      setIsKeySet(true);
    }
  }, [apiKey]);

  const handleSaveSettings = () => {
    if (apiKey.trim()) {
      localStorage.setItem('gemini_api_key', apiKey.trim());
      setIsKeySet(true);
    }
    localStorage.setItem('partner_name', partnerName.trim());
    setShowSettings(false);
  };

  const handleClearKey = () => {
    localStorage.removeItem('gemini_api_key');
    setApiKey('');
    setIsKeySet(false);
  };

  const handleClearName = () => {
    localStorage.removeItem('partner_name');
    setPartnerName('');
  };

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 dark:bg-zinc-950">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-zinc-200 dark:border-zinc-800 bg-white/80 dark:bg-zinc-900/80 backdrop-blur-lg">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/30">
              <MapPin className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <h1 className="font-semibold text-zinc-900 dark:text-zinc-100">
                GeoGuessr Companion
              </h1>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                AI Teammate
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Connection Status Pill */}
            <div className={`
              flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium
              ${isKeySet 
                ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400' 
                : 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400'
              }
            `}>
              <span className={`w-1.5 h-1.5 rounded-full ${isKeySet ? 'bg-emerald-500' : 'bg-amber-500'}`} />
              {isKeySet ? 'API Ready' : 'No API Key'}
            </div>

            {/* Settings Button */}
            <button
              onClick={() => setShowSettings(true)}
              className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              aria-label="Settings"
            >
              <Settings className="w-5 h-5 text-zinc-600 dark:text-zinc-400" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col items-center justify-center px-4 py-8">
        {isKeySet ? (
          <GameSession apiKey={apiKey} partnerName={partnerName} />
        ) : (
          <div className="flex flex-col items-center gap-6 text-center max-w-md animate-fade-in">
            <div className="flex items-center justify-center w-20 h-20 rounded-2xl bg-amber-100 dark:bg-amber-900/30">
              <Key className="w-10 h-10 text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 mb-2">
                API Key Required
              </h2>
              <p className="text-zinc-600 dark:text-zinc-400">
                To use the GeoGuessr Companion, you need to add your Gemini API key.
                Click the settings icon above to get started.
              </p>
            </div>
            <button
              onClick={() => setShowSettings(true)}
              className="px-6 py-3 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-medium rounded-xl hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors"
            >
              Add API Key
            </button>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-zinc-200 dark:border-zinc-800 py-4">
        <div className="max-w-4xl mx-auto px-4 flex items-center justify-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <AlertCircle className="w-3.5 h-3.5" />
          <span>Use headphones to prevent echo feedback</span>
        </div>
      </footer>

      {/* Settings Modal */}
      {showSettings && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-md bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 dark:border-zinc-800">
              <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                Settings
              </h2>
              <button
                onClick={() => setShowSettings(false)}
                className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <X className="w-5 h-5 text-zinc-600 dark:text-zinc-400" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="px-6 py-6 space-y-6">
              {/* Partner Name Section */}
              <div>
                <label
                  htmlFor="partnerName"
                  className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2"
                >
                  <span className="flex items-center gap-2">
                    <User className="w-4 h-4" />
                    Your Name
                  </span>
                </label>
                <input
                  id="partnerName"
                  type="text"
                  value={partnerName}
                  onChange={(e) => setPartnerName(e.target.value)}
                  placeholder="What should Gigi call you?"
                  className="
                    w-full px-4 py-3 rounded-xl
                    bg-zinc-100 dark:bg-zinc-800
                    border border-zinc-200 dark:border-zinc-700
                    text-zinc-900 dark:text-zinc-100
                    placeholder-zinc-400 dark:placeholder-zinc-500
                    focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent
                    transition-all
                  "
                />
                <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                  Gigi will use this name and may come up with fun nicknames for you
                </p>
              </div>

              {/* Divider */}
              <div className="border-t border-zinc-200 dark:border-zinc-700" />

              {/* API Key Section */}
              <div>
                <label
                  htmlFor="apiKey"
                  className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2"
                >
                  <span className="flex items-center gap-2">
                    <Key className="w-4 h-4" />
                    Gemini API Key
                  </span>
                </label>
                <input
                  id="apiKey"
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="Enter your API key..."
                  className="
                    w-full px-4 py-3 rounded-xl
                    bg-zinc-100 dark:bg-zinc-800
                    border border-zinc-200 dark:border-zinc-700
                    text-zinc-900 dark:text-zinc-100
                    placeholder-zinc-400 dark:placeholder-zinc-500
                    focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent
                    transition-all
                  "
                />
                <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                  Get your API key from{' '}
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-emerald-600 dark:text-emerald-400 hover:underline"
                  >
                    Google AI Studio
                  </a>
                </p>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex gap-3 px-6 py-4 border-t border-zinc-200 dark:border-zinc-800">
              <div className="flex gap-2">
                {isKeySet && (
                  <button
                    onClick={handleClearKey}
                    className="
                      px-3 py-2 rounded-xl text-xs
                      text-red-600 dark:text-red-400
                      hover:bg-red-50 dark:hover:bg-red-900/20
                      font-medium transition-colors
                    "
                  >
                    Clear Key
                  </button>
                )}
                {partnerName && (
                  <button
                    onClick={handleClearName}
                    className="
                      px-3 py-2 rounded-xl text-xs
                      text-zinc-500 dark:text-zinc-400
                      hover:bg-zinc-100 dark:hover:bg-zinc-800
                      font-medium transition-colors
                    "
                  >
                    Clear Name
                  </button>
                )}
              </div>
              <div className="flex-1" />
              <button
                onClick={() => setShowSettings(false)}
                className="
                  px-4 py-2.5 rounded-xl
                  text-zinc-600 dark:text-zinc-400
                  hover:bg-zinc-100 dark:hover:bg-zinc-800
                  font-medium transition-colors
                "
              >
                Cancel
              </button>
              <button
                onClick={handleSaveSettings}
                disabled={!apiKey.trim()}
                className="
                  px-6 py-2.5 rounded-xl
                  bg-emerald-600 hover:bg-emerald-700
                  text-white font-medium
                  transition-colors
                  disabled:opacity-50 disabled:cursor-not-allowed
                "
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
