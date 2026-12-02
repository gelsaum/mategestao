import { LocalDemoRepository } from './localDemoRepository';
import type { DataRepository } from './repository';
import { isSupabaseConfigured, supabase } from './supabaseClient';
import { SupabaseRepository } from './supabaseRepository';

export function createRepository(): DataRepository {
  if (isSupabaseConfigured && supabase) {
    return new SupabaseRepository(supabase);
  }
  return new LocalDemoRepository();
}

export const dataRepository: DataRepository = createRepository();
