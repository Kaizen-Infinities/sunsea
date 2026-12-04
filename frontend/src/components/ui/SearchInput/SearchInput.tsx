import React from "react";
import { FaSearch } from "react-icons/fa";

interface SearchInputProps {
    value: string;
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    placeholder?: string;
    className?: string;
    /** Set false if this search box should always take full width (e.g. inside a modal) */
    fullWidthOnMobileOnly?: boolean;
    autoFocus?: boolean;
}

const SearchInput: React.FC<SearchInputProps> = ({
    value,
    onChange,
    placeholder = "Search...",
    className = "",
    fullWidthOnMobileOnly = true,
    autoFocus = false,
}) => {
    return (
        <div
            className={`relative flex-grow ${fullWidthOnMobileOnly ? "sm:flex-grow-0" : ""
                } ${className}`}
        >
            <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle text-xs min-[992px]:text-sm pointer-events-none" />
            <input
                type="text"
                data-search-input
                autoFocus={autoFocus}
                className={`w-full ${fullWidthOnMobileOnly ? "sm:w-64" : ""
                    } pl-8 min-[992px]:pl-10 pr-3 min-[992px]:pr-4 py-1.5 min-[992px]:py-2 border border-line-soft bg-card-2 text-ink placeholder:text-ink-subtle rounded-lg text-xs min-[992px]:text-sm
                    focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all`}
                placeholder={placeholder}
                value={value}
                onChange={onChange}
            />
        </div>
    );
};

export default SearchInput;