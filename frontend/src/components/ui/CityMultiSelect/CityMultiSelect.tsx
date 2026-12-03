import React, { useState, useEffect, useMemo, useRef } from "react";
import { GetState, GetCity } from "react-country-state-city";
import { FaTimes, FaChevronDown, FaCheck, FaSearch } from "react-icons/fa";

const INDIA_COUNTRY_ID = 101;

export interface StateCityOption {
  id: number;
  name: string;
  state_code?: string;
  [key: string]: any;
}

interface CityMultiSelectProps {
  label?: string;
  value: string[];
  onChange: (selected: string[]) => void;
  error?: string;
  placeholder?: string;
  defaultStateName?: string;
}

export const CityMultiSelect: React.FC<CityMultiSelectProps> = ({
  label = "Assigned Cities",
  value = [],
  onChange,
  error,
  placeholder = "-- Select Cities --",
  defaultStateName = "Tamil Nadu",
}) => {
  const [states, setStates] = useState<StateCityOption[]>([]);
  const [selectedState, setSelectedState] = useState<string>(defaultStateName);
  const [cities, setCities] = useState<StateCityOption[]>([]);
  const [loadingCities, setLoadingCities] = useState(false);
  
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Load States on mount
  useEffect(() => {
    GetState(INDIA_COUNTRY_ID)
      .then((result: StateCityOption[]) => {
        setStates(result || []);
        if (result && result.length > 0 && !selectedState) {
          const tn = result.find((s) => s.name.toLowerCase().includes("tamil"));
          setSelectedState(tn ? tn.name : result[0].name);
        }
      })
      .catch(() => {
        setStates([]);
      });
  }, []);

  // Load cities when selectedState changes
  useEffect(() => {
    if (!selectedState || states.length === 0) {
      setCities([]);
      return;
    }

    const matchedState = states.find(
      (s) => s.name.toLowerCase() === selectedState.toLowerCase()
    );

    if (matchedState) {
      setLoadingCities(true);
      GetCity(INDIA_COUNTRY_ID, matchedState.id)
        .then((result: StateCityOption[]) => {
          setCities(result || []);
        })
        .catch(() => {
          setCities([]);
        })
        .finally(() => {
          setLoadingCities(false);
        });
    } else {
      setCities([]);
    }
  }, [selectedState, states]);

  // Click outside to close dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Filtered Cities
  const filteredCities = useMemo(() => {
    if (!searchTerm.trim()) return cities;
    const term = searchTerm.toLowerCase();
    return cities.filter((c) => c.name.toLowerCase().includes(term));
  }, [cities, searchTerm]);

  // Handle Toggle City Selection
  const handleToggleCity = (cityName: string) => {
    const exists = value.some((item) => item.toLowerCase() === cityName.toLowerCase());
    if (exists) {
      onChange(value.filter((item) => item.toLowerCase() !== cityName.toLowerCase()));
    } else {
      onChange([...value, cityName]);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && searchTerm.trim()) {
      e.preventDefault();
      const trimmed = searchTerm.trim();
      if (!value.some((item) => item.toLowerCase() === trimmed.toLowerCase())) {
        onChange([...value, trimmed]);
      }
      setSearchTerm("");
    }
  };

  const handleRemove = (indexToRemove: number) => {
    onChange(value.filter((_, idx) => idx !== indexToRemove));
  };

  return (
    <div className="w-full relative" ref={dropdownRef}>
      {label && (
        <label className="block text-xs font-semibold text-ink uppercase tracking-wider mb-1.5">
          {label}
        </label>
      )}

      {/* Input Box / Trigger */}
      <div
        onClick={() => setDropdownOpen((prev) => !prev)}
        className="w-full min-h-[38px] px-3 py-1.5 bg-card border border-line rounded-[5px] text-sm text-ink cursor-pointer flex items-center justify-between gap-2 hover:border-primary/50 transition-colors focus:outline-none focus:border-primary"
      >
        <div className="flex flex-wrap gap-1 items-center flex-1 overflow-hidden">
          {value.length === 0 ? (
            <span className="text-ink-subtle text-xs">{placeholder}</span>
          ) : (
            value.slice(0, 3).map((item, idx) => (
              <span
                key={idx}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs bg-primary/10 text-primary border border-primary/20"
                onClick={(e) => {
                  e.stopPropagation();
                  handleRemove(idx);
                }}
              >
                <span>{item}</span>
                <FaTimes size={9} className="hover:text-rose-500 cursor-pointer" />
              </span>
            ))
          )}
          {value.length > 3 && (
            <span className="text-xs text-ink-subtle font-medium ml-1">
              +{value.length - 3} more
            </span>
          )}
        </div>
        <FaChevronDown
          className={`text-ink-subtle text-xs transition-transform duration-200 ${dropdownOpen ? "rotate-180" : ""}`}
        />
      </div>

      {/* Dropdown Box */}
      {dropdownOpen && (
        <div className="absolute z-50 left-0 right-0 top-[calc(100%+4px)] bg-card border border-line rounded-md shadow-xl overflow-hidden p-2.5 space-y-2">
          {/* State selector & Search */}
          <div className="flex gap-2">
            <select
              value={selectedState}
              onChange={(e) => setSelectedState(e.target.value)}
              className="w-1/3 px-2 py-1.5 bg-card-2 border border-line rounded-[5px] text-xs text-ink focus:outline-none focus:border-primary"
            >
              {states.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
            <div className="relative flex-1">
              <FaSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-subtle" size={11} />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Search or type custom city..."
                className="w-full pl-7 pr-2.5 py-1.5 bg-card-2 border border-line rounded-lg text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:border-primary"
                autoFocus
              />
            </div>
          </div>

          {/* Cities List */}
          <div className="max-h-52 overflow-y-auto space-y-0.5 custom-scrollbar pr-1">
            {loadingCities ? (
              <div className="py-4 text-center text-xs text-ink-subtle">Loading...</div>
            ) : filteredCities.length === 0 ? (
              <div
                onClick={() => {
                  if (searchTerm.trim()) {
                    handleToggleCity(searchTerm.trim());
                    setSearchTerm("");
                  }
                }}
                className="py-3 text-center text-xs text-primary hover:underline cursor-pointer"
              >
                {searchTerm.trim() ? `+ Add "${searchTerm.trim()}"` : "No cities found"}
              </div>
            ) : (
              filteredCities.map((city) => {
                const isSelected = value.some((v) => v.toLowerCase() === city.name.toLowerCase());
                return (
                  <div
                    key={city.id || city.name}
                    onClick={() => handleToggleCity(city.name)}
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-primary/15 text-primary font-medium"
                        : "text-ink hover:bg-card-2"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-3.5 h-3.5 rounded flex items-center justify-center border text-[9px] ${
                          isSelected ? "bg-primary border-primary text-white" : "border-line"
                        }`}
                      >
                        {isSelected && <FaCheck size={7} />}
                      </span>
                      <span>{city.name}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Selected tags under input if many are selected */}
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {value.map((area, idx) => (
            <span
              key={idx}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs bg-primary/10 text-primary border border-primary/20"
            >
              <span>{area}</span>
              <button
                type="button"
                onClick={() => handleRemove(idx)}
                className="text-primary/70 hover:text-rose-500 transition-colors ml-0.5"
              >
                <FaTimes size={10} />
              </button>
            </span>
          ))}
        </div>
      )}

      {error && <div className="text-red-500 text-xs mt-1">{error}</div>}
    </div>
  );
};

export default CityMultiSelect;
