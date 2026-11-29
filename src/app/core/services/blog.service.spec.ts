import { TestBed } from '@angular/core/testing';
import { BlogService } from './blog.service';
import { INTEGRATION_CONFIG } from '../config/integration.config';
import { AppsScriptBridgeService, BridgeError } from './apps-script-bridge.service';

describe('BlogService', () => {
  let service: BlogService;
  let bridgeSpy: {
    isConfigured: ReturnType<typeof vi.fn>;
    invoke: ReturnType<typeof vi.fn>;
  };

  function setup(allowDevMockFallback: boolean, isConfigured: boolean): void {
    bridgeSpy = {
      isConfigured: vi.fn(() => isConfigured),
      invoke: vi.fn()
    };

    TestBed.configureTestingModule({
      providers: [
        BlogService,
        { provide: AppsScriptBridgeService, useValue: bridgeSpy },
        {
          provide: INTEGRATION_CONFIG,
          useValue: {
            appsScriptDeploymentUrl: isConfigured ? 'https://script.google.com/macros/s/test/exec' : '',
            blogCacheTtlMs: 300000,
            bridgeInitTimeoutMs: 5000,
            bridgeRequestTimeoutMs: 5000,
            allowDevMockFallback
          }
        }
      ]
    });

    service = TestBed.inject(BlogService);
    service.clearCache();
  }

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('loads explicit dev-fallback posts only when unconfigured and allowDevMockFallback is true', async () => {
    setup(true, false);
    const posts = await service.loadPosts();
    expect(posts.length).toBeGreaterThan(0);
    expect(service.dataSource()).toBe('dev-fallback');
    expect(service.loadState()).toBe('loaded');
  });

  it('shows error state instead of mock posts in production when unconfigured', async () => {
    setup(false, false);
    const posts = await service.loadPosts();
    expect(posts).toEqual([]);
    expect(service.loadState()).toBe('error');
    expect(service.dataSource()).toBe('none');
  });

  it('loads only Published articles from Google Sheets and caches them', async () => {
    setup(false, true);
    bridgeSpy.invoke.mockResolvedValue({
      ok: true,
      posts: [
        {
          ID: '1',
          Slug: 'published-post',
          Title: 'Published Post',
          Excerpt: 'Visible excerpt',
          Content: '## Heading\n\nBody copy',
          Category: 'Marketing',
          Status: 'Published',
          Featured: 'TRUE',
          PublishedAt: '2026-11-29'
        },
        {
          ID: '2',
          Slug: 'draft-post',
          Title: 'Draft Post',
          Status: 'Draft'
        }
      ]
    });

    const posts = await service.loadPosts();
    expect(posts.length).toBe(1);
    expect(posts[0].slug).toBe('published-post');
    expect(service.dataSource()).toBe('sheets');

    // Second call uses in-memory cache without another Apps Script call
    await service.loadPosts();
    expect(bridgeSpy.invoke).toHaveBeenCalledTimes(1);
  });

  it('preserves empty state when Blogs sheet has no published posts', async () => {
    setup(true, true);
    bridgeSpy.invoke.mockResolvedValue({ ok: true, posts: [] });

    const posts = await service.loadPosts();
    expect(posts).toEqual([]);
    expect(service.loadState()).toBe('loaded');
    expect(service.dataSource()).toBe('sheets');
  });

  it('enters error state and does not fall back to mocks when Sheet fetch fails', async () => {
    setup(true, true);
    bridgeSpy.invoke.mockRejectedValue(
      new BridgeError('READ_FAILED', 'Blogs spreadsheet permission error.')
    );

    const posts = await service.loadPosts();
    expect(posts).toEqual([]);
    expect(service.loadState()).toBe('error');
    expect(service.errorMessage()).toContain('permission error');
  });
});
