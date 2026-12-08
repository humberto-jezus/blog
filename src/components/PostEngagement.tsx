import React, { useState, useEffect } from 'react';
import { Heart, MessageSquare, Send, Share2, Check, Edit2, Trash2, X, Copy } from 'lucide-react';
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
  const [shared, setShared] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [myCommentIds, setMyCommentIds] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [author, setAuthor] = useState('');
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setHasLiked(localStorage.getItem(`liked_${postId}`) === '1');
    try {
      const savedIds = JSON.parse(localStorage.getItem(`my_comments_${postId}`) || '[]');
      if (Array.isArray(savedIds)) setMyCommentIds(savedIds);
    } catch {
      setMyCommentIds([]);
    }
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

  const handleToggleLike = async () => {
    const nextLiked = !hasLiked;
    setHasLiked(nextLiked);
    setLikes((prev) => Math.max(0, prev + (nextLiked ? 1 : -1)));
    localStorage.setItem(`liked_${postId}`, nextLiked ? '1' : '0');
    try {
      const endpoint = nextLiked ? 'like' : 'unlike';
      const res = await fetch(`/api/posts/${encodeURIComponent(postId)}/${endpoint}`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setLikes(data.likes);
      }
    } catch {
      // keep optimistic state
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShared(true);
      setTimeout(() => setShared(false), 2000);
    } catch {
      // ignore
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
        if (data.comment?.id) {
          const updatedIds = [...myCommentIds, data.comment.id];
          setMyCommentIds(updatedIds);
          localStorage.setItem(`my_comments_${postId}`, JSON.stringify(updatedIds));
        }
        setText('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (commentId: string) => {
    if (!editingText.trim()) return;
    const res = await fetch(`/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: editingText.trim() }),
    });
    if (res.ok) {
      const data = await res.json();
      setComments(data.comments || []);
      setEditingId(null);
      setEditingText('');
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    const res = await fetch(`/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      const data = await res.json();
      setComments(data.comments || []);
      const updatedIds = myCommentIds.filter((id) => id !== commentId);
      setMyCommentIds(updatedIds);
      localStorage.setItem(`my_comments_${postId}`, JSON.stringify(updatedIds));
    }
  };

  return (
    <section className="mt-14 pt-10 border-t border-gray-200">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <h3 className="text-xl font-bold text-[#1a1a1a] flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-[#0067b8]" />
          <span>{language === 'en' ? 'Likes & Comments' : 'Curtidas & Comentários'}</span>
        </h3>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleToggleLike}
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

          <button
            type="button"
            onClick={() => setShareModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-sm bg-white text-[#404040] border border-gray-200 hover:border-[#0067b8] hover:text-[#0067b8] transition-all shadow-xs cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            <span>{language === 'en' ? 'Share' : 'Compartilhar'}</span>
          </button>
        </div>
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
          {comments.map((c) => {
            const isMine = myCommentIds.includes(c.id);
            const isEditing = editingId === c.id;
            return (
              <div key={c.id} className="bg-white rounded-xl p-5 border border-gray-200 shadow-xs">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="font-bold text-sm text-[#1a1a1a]">{c.author}</span>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-gray-400">
                      {new Date(c.createdAt).toLocaleDateString(language === 'en' ? 'en-US' : 'pt-BR')}
                    </span>
                    {isMine && !isEditing && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(c.id);
                            setEditingText(c.text);
                          }}
                          title={language === 'en' ? 'Edit' : 'Editar'}
                          className="p-1 text-gray-400 hover:text-[#0067b8] transition-colors cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteComment(c.id)}
                          title={language === 'en' ? 'Delete' : 'Apagar'}
                          className="p-1 text-gray-400 hover:text-red-600 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                {isEditing ? (
                  <div className="space-y-2 mt-2">
                    <textarea
                      rows={3}
                      maxLength={1000}
                      value={editingText}
                      onChange={(e) => setEditingText(e.target.value)}
                      className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm text-[#1a1a1a]"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(c.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#0067b8] text-white text-xs font-bold cursor-pointer"
                      >
                        {language === 'en' ? 'Save' : 'Salvar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-3 py-1.5 rounded-lg bg-gray-100 text-gray-700 text-xs font-bold cursor-pointer"
                      >
                        {language === 'en' ? 'Cancel' : 'Cancelar'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-[#404040] leading-relaxed whitespace-pre-line">{c.text}</p>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-gray-500 italic">
          {language === 'en' ? 'No comments yet. Be the first to comment!' : 'Nenhum comentário ainda. Seja o primeiro a comentar!'}
        </p>
      )}
      {shareModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          onClick={() => setShareModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl border border-gray-200 shadow-xl max-w-sm w-full p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-lg font-bold text-[#1a1a1a]">
                {language === 'en' ? 'Share this article' : 'Compartilhar artigo'}
              </h4>
              <button
                type="button"
                onClick={() => setShareModalOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2.5">
              <a
                href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(window.location.href)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0a66c2] hover:bg-[#004182] text-white font-bold text-sm transition-colors"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/></svg>
                <span>LinkedIn</span>
              </a>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`${document.title} ${window.location.href}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#25d366] hover:bg-[#1ebe57] text-white font-bold text-sm transition-colors"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2m.01 1.67c2.2 0 4.26.86 5.82 2.42a8.225 8.225 0 0 1 2.41 5.83c0 4.54-3.7 8.23-8.24 8.23-1.48 0-2.93-.39-4.19-1.15l-.3-.17-3.12.82.83-3.04-.2-.32a8.188 8.188 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24m-4.53 4.3c-.16 0-.42.06-.64.3-.22.24-.84.82-.84 2 0 1.18.86 2.32.98 2.48.12.16 1.67 2.66 4.11 3.63 2.03.81 2.44.65 2.88.61.44-.04 1.42-.58 1.62-1.14.2-.56.2-1.04.14-1.14-.06-.1-.22-.16-.46-.28-.24-.12-1.42-.7-1.64-.78-.22-.08-.38-.12-.54.12-.16.24-.62.78-.76.94-.14.16-.28.18-.52.06-.24-.12-1.01-.37-1.93-1.19-.71-.64-1.2-1.42-1.34-1.66-.14-.24-.01-.37.11-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.54-1.3-.74-1.78-.2-.48-.4-.41-.54-.42h-.46z"/></svg>
                <span>WhatsApp</span>
              </a>
              <a
                href={`https://twitter.com/intent/tweet?url=${encodeURIComponent(window.location.href)}&text=${encodeURIComponent(document.title)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#111827] hover:bg-black text-white font-bold text-sm transition-colors"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
                <span>X (Twitter)</span>
              </a>
              <button
                type="button"
                onClick={handleCopyLink}
                className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-[#1a1a1a] font-bold text-sm transition-colors cursor-pointer"
              >
                {shared ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                <span>
                  {shared
                    ? (language === 'en' ? 'Link copied!' : 'Link copiado!')
                    : (language === 'en' ? 'Copy link' : 'Copiar link')}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
