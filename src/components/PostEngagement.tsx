import React, { useState, useEffect } from 'react';
import { Heart, MessageSquare, Send } from 'lucide-react';
import { useI18n } from '../contexts/I18nContext';

interface PostComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

interface PostEngagementProps {
  postId: string;
}

export const PostEngagement: React.FC<PostEngagementProps> = ({ postId }) => {
  const { language } = useI18n();
  const [likes, setLikes] = useState(0);
  const [hasLiked, setHasLiked] = useState(false);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [author, setAuthor] = useState('');
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setHasLiked(localStorage.getItem(`liked_${postId}`) === '1');
    fetch(`/api/posts/${encodeURIComponent(postId)}/engagement`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setLikes(data.likes || 0);
          setComments(data.comments || []);
        }
      })
      .catch(() => {});
  }, [postId]);

  const handleLike = async () => {
    if (hasLiked) return;
    setHasLiked(true);
    setLikes((prev) => prev + 1);
    localStorage.setItem(`liked_${postId}`, '1');
    try {
      const res = await fetch(`/api/posts/${encodeURIComponent(postId)}/like`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setLikes(data.likes);
      }
    } catch {
      // keep optimistic state
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!author.trim() || !text.trim() || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/posts/${encodeURIComponent(postId)}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ author: author.trim(), text: text.trim() }),
      });
      if (res.ok) {
        const data = await res.json();
        setComments(data.comments || []);
        setText('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mt-14 pt-10 border-t border-gray-200">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <h3 className="text-xl font-bold text-[#1a1a1a] flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-[#0067b8]" />
          <span>{language === 'en' ? 'Likes & Comments' : 'Curtidas & Comentários'}</span>
        </h3>

        <button
          type="button"
          onClick={handleLike}
          disabled={hasLiked}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-sm transition-all cursor-pointer ${
            hasLiked
              ? 'bg-red-50 text-red-600 border border-red-200'
              : 'bg-white text-[#404040] border border-gray-200 hover:border-red-300 hover:text-red-600 shadow-xs'
          }`}
        >
          <Heart className={`w-4 h-4 ${hasLiked ? 'fill-red-600 text-red-600' : ''}`} />
          <span>{likes}</span>
          <span>{language === 'en' ? (hasLiked ? 'Liked' : 'Like') : (hasLiked ? 'Curtido' : 'Curtir')}</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="bg-gray-50 rounded-2xl p-6 border border-gray-200 mb-8 space-y-4">
        <div>
          <label className="block text-sm font-bold text-[#1a1a1a] mb-1.5">
            {language === 'en' ? 'Your Name' : 'Seu Nome'}
          </label>
          <input
            type="text"
            required
            maxLength={80}
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder={language === 'en' ? 'e.g. John Doe' : 'Ex: João Silva'}
            className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-[#1a1a1a] focus:outline-none focus:ring-2 focus:ring-[#0067b8]/20 focus:border-[#0067b8]"
          />
        </div>
        <div>
          <label className="block text-sm font-bold text-[#1a1a1a] mb-1.5">
            {language === 'en' ? 'Comment' : 'Comentário'}
          </label>
          <textarea
            required
            maxLength={1000}
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              language === 'en'
                ? 'Share your thoughts or questions about this article...'
                : 'Compartilhe sua opinião ou dúvida sobre este artigo...'
            }
            className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-[#1a1a1a] focus:outline-none focus:ring-2 focus:ring-[#0067b8]/20 focus:border-[#0067b8]"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0067b8] hover:bg-[#005a9e] text-white font-bold text-sm transition-colors shadow-xs cursor-pointer disabled:opacity-60"
        >
          <Send className="w-4 h-4" />
          <span>
            {submitting
              ? (language === 'en' ? 'Posting...' : 'Enviando...')
              : (language === 'en' ? 'Post Comment' : 'Enviar Comentário')}
          </span>
        </button>
      </form>

      {comments.length > 0 ? (
        <div className="space-y-4">
          {comments.map((c) => (
            <div key={c.id} className="bg-white rounded-xl p-5 border border-gray-200 shadow-xs">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="font-bold text-sm text-[#1a1a1a]">{c.author}</span>
                <span className="text-xs text-gray-400">
                  {new Date(c.createdAt).toLocaleDateString(language === 'en' ? 'en-US' : 'pt-BR')}
                </span>
              </div>
              <p className="text-sm text-[#404040] leading-relaxed whitespace-pre-line">{c.text}</p>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-gray-500 italic">
          {language === 'en' ? 'No comments yet. Be the first to comment!' : 'Nenhum comentário ainda. Seja o primeiro a comentar!'}
        </p>
      )}
    </section>
  );
};
