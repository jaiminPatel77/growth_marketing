import {
  Component,
  ChangeDetectionStrategy,
  computed,
  effect,
  input,
  signal
} from '@angular/core';
import { BlogColor } from '../../../core/models/blog.model';
import { resolveBlogImageCandidates } from '../../../core/utils/blog-content.utils';

@Component({
  selector: 'app-blog-cover',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="blog-thumb"
      [class]="color()"
      [class.has-cover-image]="showImage()"
      [class.is-dialog-cover]="variant() === 'dialog'"
    >
      @if (showImage()) {
        <img
          [src]="activeSrc()"
          [alt]="altText()"
          class="blog-cover-img"
          [class.is-loaded]="isLoaded()"
          loading="lazy"
          decoding="async"
          referrerpolicy="no-referrer"
          (load)="onLoad()"
          (error)="onError()"
        />
      }
      @if (!showImage() || !isLoaded()) {
        <svg class="icon" aria-hidden="true">
          <use [attr.href]="'#i-' + icon()"></use>
        </svg>
      }
    </div>
  `,
  styles: [`
    :host {
      display: block;
      width: 100%;
    }

    .blog-thumb {
      width: 100%;
      aspect-ratio: 16 / 9;
      min-height: 175px;
      display: grid;
      place-items: center;
      position: relative;
      overflow: hidden;
      isolation: isolate;
    }

    .blog-thumb.is-dialog-cover {
      border-radius: 18px;
      aspect-ratio: 16 / 9;
      min-height: 210px;
      max-height: 400px;
      margin-bottom: 24px;
      border: 1px solid rgba(6, 40, 53, 0.08);
    }

    .blog-thumb.is-dialog-cover.has-cover-image {
      background: #f7f9fb;
    }

    .blog-thumb:before,
    .blog-thumb:after {
      content: "";
      position: absolute;
      border-radius: 50%;
      z-index: -1;
    }

    .blog-thumb:before {
      width: 220px;
      height: 220px;
      border: 28px solid rgba(255, 255, 255, 0.12);
      right: -60px;
      top: -95px;
    }

    .blog-thumb:after {
      width: 190px;
      height: 190px;
      border: 2px solid rgba(255, 255, 255, 0.3);
      left: -60px;
      bottom: -110px;
    }

    .blog-thumb .icon {
      width: 84px;
      height: 84px;
      color: white;
      stroke-width: 1.25;
      filter: drop-shadow(0 9px 11px rgba(0, 0, 0, 0.12));
    }

    .blog-thumb.orange { background: linear-gradient(145deg, #ffb265, #f16b1c); }
    .blog-thumb.teal   { background: linear-gradient(145deg, #1d7880, #092d3b); }
    .blog-thumb.gold   { background: linear-gradient(145deg, #ffd380, #ff9d44); }
    .blog-thumb.navy   { background: linear-gradient(145deg, #2c5267, #061d2e); }
    .blog-thumb.coral  { background: linear-gradient(145deg, #fe997a, #f06f52); }
    .blog-thumb.mint   { background: linear-gradient(145deg, #66b6af, #0d6a6d); }

    .blog-cover-img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      opacity: 0;
      transition: opacity 0.25s ease;
      z-index: 1;
    }

    .blog-thumb.is-dialog-cover .blog-cover-img {
      object-fit: contain;
    }

    .blog-cover-img.is-loaded {
      opacity: 1;
    }

    @media (max-width: 570px) {
      .blog-thumb {
        min-height: 160px;
      }
      .blog-thumb.is-dialog-cover {
        min-height: 165px;
      }
    }
  `]
})
export class BlogCoverComponent {
  readonly imageUrl = input<string>('');
  readonly alt = input<string>('');
  readonly title = input<string>('');
  readonly color = input<BlogColor>('orange');
  readonly icon = input<string>('spark');
  readonly variant = input<'card' | 'dialog'>('card');

  private readonly candidateIndex = signal<number>(0);
  readonly isLoaded = signal<boolean>(false);

  private readonly resolved = computed(() => resolveBlogImageCandidates(this.imageUrl()));
  readonly activeSrc = computed<string>(() => {
    const list = this.resolved().candidates;
    const idx = this.candidateIndex();
    return idx >= 0 && idx < list.length ? list[idx] : '';
  });

  readonly showImage = computed<boolean>(() => Boolean(this.activeSrc()));
  readonly altText = computed<string>(() => this.alt().trim() || this.title().trim() || 'Blog cover image');

  constructor() {
    effect(() => {
      // Reset candidate index and loaded state whenever imageUrl changes
      this.imageUrl();
      this.candidateIndex.set(0);
      this.isLoaded.set(false);
    });
  }

  onLoad(): void {
    this.isLoaded.set(true);
  }

  onError(): void {
    this.isLoaded.set(false);
    const total = this.resolved().candidates.length;
    const next = this.candidateIndex() + 1;
    if (next < total) {
      this.candidateIndex.set(next);
    } else {
      // Exhausted all candidates -> hide <img> and display branded fallback icon
      this.candidateIndex.set(total);
    }
  }
}

