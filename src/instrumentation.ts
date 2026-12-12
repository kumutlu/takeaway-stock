export async function register(){
  if(process.env.NEXT_RUNTIME==='nodejs' && process.env.K_SERVICE && process.env.NEXT_PHASE!=='phase-production-build'){
    const {store}=await import('./lib/firebase/admin');
    const {consolidateBrands}=await import('./lib/brand-transfer');
    await consolidateBrands(store);
  }
}
