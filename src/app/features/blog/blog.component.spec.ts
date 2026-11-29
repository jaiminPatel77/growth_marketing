import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BlogComponent } from './blog.component';
import { INTEGRATION_CONFIG } from '../../core/config/integration.config';

describe('BlogComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BlogComponent],
      providers: [
        provideRouter([]),
        {
          provide: INTEGRATION_CONFIG,
          useValue: {
            appsScriptDeploymentUrl: '',
            blogCacheTtlMs: 300000,
            bridgeInitTimeoutMs: 5000,
            bridgeRequestTimeoutMs: 5000,
            allowDevMockFallback: true
          }
        }
      ]
    }).compileComponents();
  });

  it('should create blog component and load posts', async () => {
    const fixture = TestBed.createComponent(BlogComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance).toBeTruthy();
    expect(fixture.componentInstance.filteredPosts().length).toBeGreaterThan(0);
  });

  it('should filter posts when category changes', async () => {
    const fixture = TestBed.createComponent(BlogComponent);
    const comp = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    comp.setCategory('Social Media');
    fixture.detectChanges();
    expect(comp.filteredPosts().length).toBeGreaterThan(0);
    expect(comp.filteredPosts().every(p => p.category === 'Social Media')).toBe(true);
  });

  it('should open and close article reader', async () => {
    const fixture = TestBed.createComponent(BlogComponent);
    const comp = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    const samplePost = comp.filteredPosts()[0];
    comp.openArticle(samplePost);
    expect(comp.selectedArticle()).toBe(samplePost);
    comp.closeArticle();
    expect(comp.selectedArticle()).toBeNull();
  });
});
