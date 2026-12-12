const context = import.meta.env.VITE_DEPLOY_CONTEXT as string | undefined
const testData = import.meta.env.VITE_PREVIEW_DATA === 'test'

/**
 * A strip along the top of Netlify previews, saying which database they use. Previews get their own
 * Supabase project by setting VITE_PREVIEW_DATA=test with its address and key for previews only (README).
 */
export function PreviewBanner() {
  if (!context || context === 'production') return null
  return (
    <div
      role="note"
      className={`px-4 py-1.5 text-center text-caption font-medium ${testData ? 'bg-accent-soft text-fg' : 'bg-[#9b3b32] text-white'}`}
    >
      {testData ? 'Preview with test data. Changes here do not touch real leads.' : 'Preview using the live database. Changes here change real leads.'}
    </div>
  )
}
