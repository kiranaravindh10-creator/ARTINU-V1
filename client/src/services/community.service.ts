import type {
  ActivityItem,
  AdminInstallation,
  AdminLocation,
  AppreciationState,
  Artwork,
  ArtworkWithArtist,
  CommunityComment,
  CommunityInsights,
  CommunityPhotographer,
  CommunityPost,
  CommunitySidebar,
  CommunityThemeDetail,
  CommunityThemeSummary,
  DiscoveryGroup,
  FeedTab,
  GalleryCategory,
  InstallationCreateInput,
  InstallationHistoryEntry,
  InstallationUpdateInput,
  LocationCategory,
  LocationDetail,
  LocationInput,
  MapData,
  Paginated,
  PhotographerInsights,
  PlaceResult,
  PublicLocation,
  SpaceInstallation,
  ThemeInput,
} from '@artinu/shared';
import { api } from '@/lib/api';
import { fileToImageDataUrl } from '@/lib/utils';
import { visitorHeaders } from '@/lib/visitor';

export interface FeedPage extends Paginated<CommunityPost> {
  needsSignIn?: boolean;
  needsLocation?: boolean;
}

export interface DiscoveryShelf {
  group: DiscoveryGroup;
  label: string;
  total: number;
  photographers: CommunityPhotographer[];
}

export interface ModerationComment extends CommunityComment {
  artwork: { id: string; title: string; thumbnailUrl: string } | null;
}

/** Every community call carries the browser's visitor id; the server ignores it when signed in. */
const withVisitor = () => ({ headers: visitorHeaders() });

export const communityService = {
  async feed(params: { tab: FeedTab; page: number; pageSize?: number; category?: GalleryCategory; lat?: number; lng?: number }) {
    return (await api.get<FeedPage>('/community/feed', { params, ...withVisitor() })).data;
  },
  async post(artworkId: string) {
    return (await api.get<CommunityPost>(`/community/posts/${artworkId}`, withVisitor())).data;
  },
  async appreciationState(artworkId: string) {
    return (await api.get<AppreciationState>(`/community/posts/${artworkId}/appreciation`, withVisitor())).data;
  },
  async appreciate(artworkId: string) {
    return (await api.post<AppreciationState>(`/community/posts/${artworkId}/appreciation`, undefined, withVisitor())).data;
  },
  async withdrawAppreciation(artworkId: string) {
    return (await api.delete<AppreciationState>(`/community/posts/${artworkId}/appreciation`, withVisitor())).data;
  },
  async comments(artworkId: string) {
    return (await api.get<CommunityComment[]>(`/community/posts/${artworkId}/comments`, withVisitor())).data;
  },
  async addComment(artworkId: string, body: string) {
    return (await api.post<CommunityComment>(`/community/posts/${artworkId}/comments`, { body })).data;
  },
  async deleteComment(commentId: string) {
    await api.delete(`/community/comments/${commentId}`);
  },
  async photographers(params: { q?: string; group?: DiscoveryGroup; category?: GalleryCategory; city?: string; page?: number; pageSize?: number }) {
    return (await api.get<Paginated<CommunityPhotographer>>('/community/photographers', { params })).data;
  },
  async shelves() {
    return (await api.get<DiscoveryShelf[]>('/community/photographers/groups')).data;
  },
  async recordVisit(artistId: string) {
    await api.post(`/community/photographers/${artistId}/visit`, undefined, withVisitor());
  },
  async sidebar() {
    return (await api.get<CommunitySidebar>('/community/sidebar', withVisitor())).data;
  },
  async map(params: { category?: GalleryCategory; q?: string }) {
    return (await api.get<MapData>('/community/map', { params, ...withVisitor() })).data;
  },
  async places(q: string) {
    return (await api.get<PlaceResult[]>('/community/places', { params: { q } })).data;
  },
  async location(slug: string) {
    return (await api.get<LocationDetail>(`/community/locations/${slug}`)).data;
  },
  async inSpaces(params: { category?: LocationCategory; city?: string; artist?: string }) {
    return (await api.get<{ installations: SpaceInstallation[]; locations: PublicLocation[] }>('/community/in-spaces', { params })).data;
  },
  async themes() {
    return (await api.get<CommunityThemeSummary[]>('/community/themes')).data;
  },
  async theme(slug: string) {
    return (await api.get<CommunityThemeDetail>(`/community/themes/${slug}`, withVisitor())).data;
  },
  async enterTheme(themeId: string, artworkId: string, note?: string) {
    return (await api.post(`/community/themes/${themeId}/entries`, { artworkId, note: note || null })).data;
  },
  async withdrawEntry(themeId: string, artworkId: string) {
    await api.delete(`/community/themes/${themeId}/entries/${artworkId}`);
  },
  async activity() {
    return (await api.get<ActivityItem[]>('/community/me/activity')).data;
  },
  async insights() {
    return (await api.get<PhotographerInsights>('/community/me/insights')).data;
  },
  /** The existing follow toggle. */
  async toggleFollow(artistId: string) {
    return (await api.post<{ following: boolean; followers: number }>(`/users/artists/${artistId}/follow`)).data;
  },
  /** The existing saved-photographs toggle (the wishlist). */
  async toggleSave(artworkId: string) {
    return (await api.post<{ wishlisted: boolean }>(`/artworks/${artworkId}/wishlist`)).data;
  },
  async saved() {
    return (await api.get<ArtworkWithArtist[]>('/artworks/wishlist')).data;
  },
  /** The signed-in photographer's published photographs, for theme entries. */
  async myPublished() {
    const { data } = await api.get<Artwork[] | { items: Artwork[] }>('/artworks/mine');
    return (Array.isArray(data) ? data : data.items).filter((artwork) => artwork.status === 'approved');
  },
};

export const communityAdminService = {
  async locations() {
    return (await api.get<AdminLocation[]>('/admin/locations')).data;
  },
  async installableLocations() {
    return (await api.get<AdminLocation[]>('/admin/locations/installable')).data;
  },
  async createLocation(input: LocationInput) {
    return (await api.post<AdminLocation>('/admin/locations', input)).data;
  },
  async updateLocation(id: string, patch: Partial<LocationInput>) {
    return (await api.patch<AdminLocation>(`/admin/locations/${id}`, patch)).data;
  },
  async deleteLocation(id: string) {
    await api.delete(`/admin/locations/${id}`);
  },
  async installations(params: { locationId?: string; state?: string; q?: string } = {}) {
    return (await api.get<AdminInstallation[]>('/admin/installations', { params })).data;
  },
  async createInstallations(input: InstallationCreateInput) {
    return (
      await api.post<{ created: AdminInstallation[]; skipped: { artworkId: string; reason: string }[] }>('/admin/installations', input)
    ).data;
  },
  async updateInstallation(id: string, patch: InstallationUpdateInput) {
    return (await api.patch<AdminInstallation>(`/admin/installations/${id}`, patch)).data;
  },
  async deleteInstallation(id: string) {
    await api.delete(`/admin/installations/${id}`);
  },
  async installationHistory(id: string) {
    return (await api.get<InstallationHistoryEntry[]>(`/admin/installations/${id}/history`)).data;
  },
  async themes() {
    return (await api.get<CommunityThemeSummary[]>('/admin/community/themes')).data;
  },
  async createTheme(input: ThemeInput) {
    return (await api.post('/admin/community/themes', input)).data;
  },
  async updateTheme(id: string, patch: Partial<ThemeInput>) {
    return (await api.patch(`/admin/community/themes/${id}`, patch)).data;
  },
  async deleteTheme(id: string) {
    return (await api.delete<{ deleted: boolean; archived: boolean }>(`/admin/community/themes/${id}`)).data;
  },
  async comments() {
    return (await api.get<ModerationComment[]>('/admin/community/comments')).data;
  },
  async moderateComment(id: string, status: 'visible' | 'hidden') {
    return (await api.patch(`/admin/community/comments/${id}`, { status })).data;
  },
  async insights(days: number) {
    return (await api.get<CommunityInsights>('/admin/community/insights', { params: { days } })).data;
  },
  /** A logo, cover or theme image, through the existing upload endpoint. */
  async uploadImage(file: File) {
    const imageBase64 = await fileToImageDataUrl(file);
    return (await api.post<{ url: string }>('/uploads', { imageBase64, folder: 'locations', fileName: file.name })).data.url;
  },
};
