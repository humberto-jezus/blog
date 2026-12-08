import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import NetworkBackground from '../components/NetworkBackground';
import ArticleContent from '../components/ArticleContent';
import PageSectionsRenderer from '../components/PageSectionsRenderer';
import { CertificationsSection } from '../components/CertificationsSection';
import { useI18n } from '../contexts/I18nContext';
import { PageContent } from '../types';
import { fetchPageById } from '../utils/api';
import { useSeo } from '../hooks/useSeo';
import {
  DEFAULT_ABOUT_CONTENT,
  mergeAboutConfig,
  PAGE_ICON_MAP,
} from '../utils/pageDefaults';

export default function About() {
  const { t, language } = useI18n();
  const [customAbout, setCustomAbout] = useState<PageContent | null>(null);

  useEffect(() => {
    let active = true;
    fetchPageById('about')
      .then((data) => {
        if (active && data) setCustomAbout(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const hasCustomConfig = Boolean(customAbout?.aboutConfig);
  const aboutConfig = mergeAboutConfig(customAbout?.aboutConfig);

  const heroTitle =
    language === 'en' ? t('about.title') : (customAbout?.title?.trim() || t('about.title'));
  const heroSubtitle =
    language === 'en'
      ? t('about.subtitle')
      : (customAbout?.subtitle !== undefined && customAbout.subtitle.trim()
          ? customAbout.subtitle
          : t('about.subtitle'));

  useSeo({
    title: `${heroTitle} | Humberto Jezus – Cloud Infrastructure Architect & MCT`,
    description: heroSubtitle,
  });

  const mainBodyContent =
    `<p>${t('about.p1')}</p><p>${t('about.p2')}</p><p>${t('about.p3')}</p>`;

  // Localized specialties
  const specialtiesList =
    language === 'en'
      ? [
          {
            icon: 'shield' as const,
            title: t('about.spec1Title'),
            description: t('about.spec1Desc'),
          },
          {
            icon: 'cloud' as const,
            title: t('about.spec2Title'),
            description: t('about.spec2Desc'),
          },
          {
            icon: 'chart' as const,
            title: t('about.spec3Title'),
            description: t('about.spec3Desc'),
          },
          {
            icon: 'code' as const,
            title: t('about.spec4Title'),
            description: t('about.spec4Desc'),
          },
        ]
      : aboutConfig.specialties;

  return (
    <div className="bg-[#faf9f8] min-h-screen font-sans pb-28">
      {/* Hero Section */}
      <div className="relative overflow-hidden py-28 sm:py-32 px-4 text-center bg-[#010510]">
        <NetworkBackground />
        <div className="relative z-10 max-w-3xl mx-auto">
          <img
            src="/images/humberto-avatar.jpg"
            alt="Humberto Jezus"
            className="w-28 h-28 sm:w-32 sm:h-32 rounded-full object-cover border-4 border-white/90 shadow-xl mx-auto mb-6"
          />
          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="text-4xl sm:text-5xl md:text-6xl font-bold text-white drop-shadow-lg tracking-tight"
          >
            {heroTitle}
          </motion.h1>
          {heroSubtitle && (
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
              className="mt-6 text-lg md:text-2xl font-medium text-white/95 drop-shadow-md leading-relaxed"
            >
              {heroSubtitle}
            </motion.p>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-20">
        <div className="mx-auto max-w-3xl bg-white rounded-xl border border-gray-200 p-8 sm:p-12 shadow-sm">
          <ArticleContent content={mainBodyContent} />
        </div>
      </div>

      {/* Specialties */}
      {aboutConfig.showSpecialties && specialtiesList.length > 0 && (
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-24">
          <div className="mx-auto max-w-2xl text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-[#1a1a1a]">
              {language === 'en'
                ? t('about.specialties')
                : (hasCustomConfig ? aboutConfig.specialtiesTitle : t('about.specialties'))}
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {specialtiesList.map((spec, index) => {
              const Icon = PAGE_ICON_MAP[spec.icon] || PAGE_ICON_MAP.shield;
              return (
                <motion.div
                  key={`${spec.title}-${index}`}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.5, delay: index * 0.08, ease: [0.16, 1, 0.3, 1] }}
                  className="bg-white border border-gray-200 rounded-xl p-8 shadow-sm transition-all hover:-translate-y-1 hover:shadow-md"
                >
                  <div className="mb-6 inline-flex h-12 w-12 items-center justify-center rounded-lg bg-blue-50">
                    <Icon className="h-6 w-6 text-[#0067b8]" aria-hidden="true" />
                  </div>
                  <h3 className="text-xl font-bold text-[#1a1a1a] mb-3">{spec.title}</h3>
                  <p className="text-base font-medium text-[#4a4a4a] leading-relaxed">
                    {spec.description}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </div>
      )}

      {/* 20 Validated Certifications Section */}
      <div className="mt-20">
        <CertificationsSection />
      </div>

      {/* Community */}
      {aboutConfig.showCommunity && aboutConfig.community.length > 0 && (
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-20">
          <div className="mx-auto max-w-2xl text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-bold text-[#1a1a1a]">
              {language === 'en'
                ? t('about.community')
                : (hasCustomConfig ? aboutConfig.communityTitle : t('about.community'))}
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {aboutConfig.community.map((block, idx) => {
              const Icon = PAGE_ICON_MAP[block.icon] || PAGE_ICON_MAP.rocket;
              const isAzureTar = block.title.toLowerCase().includes('azure training');
              const isReactor = block.title.toLowerCase().includes('reactor');
              const isMvpConf = block.title.toLowerCase().includes('mvp conf');

              const blockTitle =
                language === 'en' && isMvpConf ? 'MVP Conf – Speaker' : block.title;

              const blockDesc =
                language === 'en'
                  ? isAzureTar
                    ? t('about.azureTar1')
                    : isReactor
                    ? t('about.reactor1')
                    : isMvpConf
                    ? 'Speaker at the largest Microsoft community event in Brazil, sharing real-world cases on Microsoft Azure architecture, security, and governance.'
                    : block.description
                  : block.description;

              const blockHighlights =
                language === 'en'
                  ? isAzureTar
                    ? [t('about.azureTar2'), t('about.azureTar3'), t('about.azureTar4')]
                    : isReactor
                    ? [
                        t('about.reactor2'),
                        'Get to know Microsoft Dev Box (Microsoft Reactor): https://developer.microsoft.com/pt-br/reactor/events/17153/',
                        'Azure Lab Services (Microsoft Reactor): https://developer.microsoft.com/pt-br/reactor/events/18630/',
                      ]
                    : isMvpConf
                    ? [
                        'FinOps Strategies and Model Routing in Microsoft Foundry: https://www.mvpconf.com.br/conf/br/2026/talks/17787f95-9b92-434a-b363-ae2a4504c7b3',
                        'Speaker Profile (MVP Conf 2026): https://www.mvpconf.com.br/conf/br/2026/speakers/71916fcb-d2a2-4d2d-9db9-edbdec3e400d',
                      ]
                    : block.highlights
                  : block.highlights;

              return (
                <motion.div
                  key={`${block.title}-${idx}`}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  className="bg-white border border-gray-200 rounded-xl p-8 shadow-sm hover:shadow-md transition-shadow"
                >
                  <div className="flex items-center gap-3 mb-6">
                    <div className="p-2.5 bg-blue-50 rounded-lg">
                      <Icon className="h-6 w-6 text-[#0067b8]" />
                    </div>
                    <h3 className="text-2xl font-bold text-[#1a1a1a]">{blockTitle}</h3>
                  </div>
                  {blockDesc && (
                    <p className="text-base font-medium text-[#4a4a4a] mb-6 leading-relaxed">
                      {blockDesc}
                    </p>
                  )}
                  {blockHighlights && blockHighlights.length > 0 && (
                    <ul className="space-y-3">
                      {blockHighlights.map((item, i) => {
                        const urlMatch = item.match(/^(.*?):\s*(https?:\/\/\S+)$/);
                        return (
                          <li
                            key={i}
                            className="flex items-start gap-2.5 text-base font-semibold text-[#242424]"
                          >
                            <div className="h-2 w-2 rounded-full bg-[#0067b8] shrink-0 mt-2" />
                            {urlMatch ? (
                              <a
                                href={urlMatch[2]}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[#0067b8] hover:underline"
                              >
                                {urlMatch[1]}
                              </a>
                            ) : (
                              <span>{item}</span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </motion.div>
              );
            })}
          </div>
        </div>
      )}

      {customAbout?.sections && customAbout.sections.length > 0 && (
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-24">
          <PageSectionsRenderer sections={customAbout.sections} />
        </div>
      )}
    </div>
  );
}
