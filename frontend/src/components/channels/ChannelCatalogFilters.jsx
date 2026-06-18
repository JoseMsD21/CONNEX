// Presentational tab bar for filtering channels by category.
// Receives categories from the parent and delegates selection via callback.
export default function ChannelCatalogFilters({ categories, activeCategory, onCategoryChange }) {
  const activeClasses =
    'px-4 py-2 rounded-full text-sm font-medium bg-indigo-600 text-white transition-colors cursor-pointer';
  const inactiveClasses =
    'px-4 py-2 rounded-full text-sm font-medium bg-slate-800 border border-slate-700 text-slate-400 hover:bg-slate-700 transition-colors cursor-pointer';

  return (
    <div className="flex gap-2 flex-wrap">
      {categories.map((cat) => (
        <button
          key={cat.id}
          onClick={() => onCategoryChange(cat.id)}
          className={cat.id === activeCategory ? activeClasses : inactiveClasses}
        >
          {cat.label}
        </button>
      ))}
    </div>
  );
}
