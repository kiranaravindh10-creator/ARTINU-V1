import type {
  SigninPagePublic,
  SigninSettings,
  SigninSettingsInput,
  SigninSlideAdmin,
  SigninSlideCreateInput,
  SigninSlideUpdateInput,
} from '@artinu/shared';
import { api } from '@/lib/api';

/** The sign-in page's photography, and Console → Sign-in Page Manager. */
export const signinPageService = {
  /** Public: active slides of approved photographs, the background and the timing. */
  async page() {
    return (await api.get<SigninPagePublic>('/signin-page')).data;
  },

  async slides() {
    return (await api.get<SigninSlideAdmin[]>('/admin/signin-page/slides')).data;
  },
  async addSlide(input: SigninSlideCreateInput) {
    return (await api.post<SigninSlideAdmin>('/admin/signin-page/slides', input)).data;
  },
  async updateSlide(id: string, input: SigninSlideUpdateInput) {
    return (await api.patch<SigninSlideAdmin>(`/admin/signin-page/slides/${id}`, input)).data;
  },
  async removeSlide(id: string) {
    await api.delete(`/admin/signin-page/slides/${id}`);
  },
  async reorder(ids: string[]) {
    return (await api.put<SigninSlideAdmin[]>('/admin/signin-page/slides/order', { ids })).data;
  },
  async settings() {
    return (await api.get<SigninSettings>('/admin/signin-page/settings')).data;
  },
  async saveSettings(input: SigninSettingsInput) {
    return (await api.put<SigninSettings>('/admin/signin-page/settings', input)).data;
  },
};

/** The public page's query key - Console invalidates it after every change. */
export const SIGNIN_PAGE_KEY = ['auth', 'signin-page'] as const;
