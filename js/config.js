/* Where the cars are stored. Both values are safe to be public: the database rules only
   let visitors read cars on sale, and only signed-in admins can change anything.
   Find them in Supabase: Project Settings > API Keys (publishable key) and Data API (URL). */
window.CVM_CONFIG = {
  supabaseUrl: 'https://efkcoeuhsmshcrtgfejx.supabase.co',
  supabaseKey: 'sb_publishable_taMngMKq_618Hi4KtuUVvg_RqrHaSBf'
};
