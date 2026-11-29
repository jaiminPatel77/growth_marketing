import {
  Component,
  Input,
  Output,
  EventEmitter,
  HostListener,
  ChangeDetectionStrategy
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { BlogContentBlock, BlogPost } from '../../../core/models/blog.model';
import { BlogCoverComponent } from '../blog-cover/blog-cover.component';
import {
  formatPublishedDate,
  parseSafeBlogBlocks
} from '../../../core/utils/blog-content.utils';

@Component({
  selector: 'app-article-dialog',
  standalone: true,
  imports: [RouterLink, BlogCoverComponent],
  templateUrl: './article-dialog.component.html',
  styleUrl: './article-dialog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ArticleDialogComponent {
  @Input() post: BlogPost | null = null;
  @Output() closeDialog = new EventEmitter<void>();

  get blocks(): BlogContentBlock[] {
    if (!this.post) {
      return [];
    }
    return parseSafeBlogBlocks(this.post.content, this.post.sections);
  }

  get formattedDate(): string {
    return this.post ? formatPublishedDate(this.post.publishedAt) : '';
  }

  get readingTimeMinutes(): number {
    if (!this.post) {
      return 1;
    }
    const sectionWords = this.post.sections
      ? this.post.sections.map(s => `${s.heading} ${s.paragraph}`).join(' ')
      : '';
    const allText = `${this.post.title} ${this.post.excerpt} ${this.post.content} ${sectionWords}`.trim();
    const wordCount = allText ? allText.split(/\s+/).length : 0;
    return Math.max(1, Math.ceil(wordCount / 180));
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.post) {
      this.closeDialog.emit();
    }
  }

  handleBackdropClick(event: MouseEvent): void {
    if ((event.target as HTMLElement).classList.contains('article-dialog-backdrop')) {
      this.closeDialog.emit();
    }
  }
}
