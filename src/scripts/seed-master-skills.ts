import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { Repository } from 'typeorm';
import { MasterSkillsDictionary } from '../candidate/entities/master-skills-dictionary.entity';
import { SkillCategory } from '../candidate/entities/candidate-skill.entity';
import { getRepositoryToken } from '@nestjs/typeorm';

interface SkillSeed {
  standardizedName: string;
  displayName: string;
  category: SkillCategory;
  aliases: string[];
  relatedSkills: string[];
  description?: string;
}

const MASTER_SKILLS: SkillSeed[] = [
  // Programming Languages
  {
    standardizedName: 'javascript',
    displayName: 'JavaScript',
    category: SkillCategory.PROGRAMMING_LANGUAGE,
    aliases: ['js', 'ecmascript', 'es6', 'es2015'],
    relatedSkills: ['react', 'nodejs', 'vue', 'angular'],
    description: 'Dynamic programming language for web development'
  },
  {
    standardizedName: 'python',
    displayName: 'Python',
    category: SkillCategory.PROGRAMMING_LANGUAGE,
    aliases: ['python3', 'py'],
    relatedSkills: ['django', 'flask', 'fastapi', 'pandas'],
    description: 'High-level programming language'
  },
  {
    standardizedName: 'typescript',
    displayName: 'TypeScript',
    category: SkillCategory.PROGRAMMING_LANGUAGE,
    aliases: ['ts'],
    relatedSkills: ['javascript', 'react', 'angular', 'nodejs'],
    description: 'Typed superset of JavaScript'
  },
  {
    standardizedName: 'java',
    displayName: 'Java',
    category: SkillCategory.PROGRAMMING_LANGUAGE,
    aliases: ['java8', 'java11', 'java17'],
    relatedSkills: ['spring', 'hibernate', 'maven', 'gradle'],
    description: 'Object-oriented programming language'
  },

  // Frontend Frameworks
  {
    standardizedName: 'react',
    displayName: 'React',
    category: SkillCategory.FRONTEND_FRAMEWORK,
    aliases: ['reactjs', 'react.js'],
    relatedSkills: ['javascript', 'typescript', 'redux', 'nextjs'],
    description: 'JavaScript library for building user interfaces'
  },
  {
    standardizedName: 'vue',
    displayName: 'Vue.js',
    category: SkillCategory.FRONTEND_FRAMEWORK,
    aliases: ['vuejs', 'vue.js'],
    relatedSkills: ['javascript', 'typescript', 'nuxtjs'],
    description: 'Progressive JavaScript framework'
  },
  {
    standardizedName: 'angular',
    displayName: 'Angular',
    category: SkillCategory.FRONTEND_FRAMEWORK,
    aliases: ['angularjs', 'angular2+'],
    relatedSkills: ['typescript', 'rxjs', 'ngrx'],
    description: 'Platform for building mobile and desktop web applications'
  },

  // Backend Frameworks
  {
    standardizedName: 'nodejs',
    displayName: 'Node.js',
    category: SkillCategory.BACKEND_FRAMEWORK,
    aliases: ['node', 'node.js', 'nodejs'],
    relatedSkills: ['javascript', 'express', 'nestjs', 'mongodb'],
    description: 'JavaScript runtime built on Chrome V8 engine'
  },
  {
    standardizedName: 'express',
    displayName: 'Express.js',
    category: SkillCategory.BACKEND_FRAMEWORK,
    aliases: ['expressjs', 'express.js'],
    relatedSkills: ['nodejs', 'javascript', 'mongodb', 'postgresql'],
    description: 'Fast, unopinionated web framework for Node.js'
  },
  {
    standardizedName: 'django',
    displayName: 'Django',
    category: SkillCategory.BACKEND_FRAMEWORK,
    aliases: ['django-rest-framework', 'drf'],
    relatedSkills: ['python', 'postgresql', 'redis', 'celery'],
    description: 'High-level Python web framework'
  },
  {
    standardizedName: 'flask',
    displayName: 'Flask',
    category: SkillCategory.BACKEND_FRAMEWORK,
    aliases: ['flask-restful'],
    relatedSkills: ['python', 'sqlalchemy', 'jinja2'],
    description: 'Lightweight WSGI web application framework'
  },

  // Databases
  {
    standardizedName: 'postgresql',
    displayName: 'PostgreSQL',
    category: SkillCategory.DATABASE,
    aliases: ['postgres', 'psql'],
    relatedSkills: ['sql', 'database-design', 'orm'],
    description: 'Advanced open source relational database'
  },
  {
    standardizedName: 'mysql',
    displayName: 'MySQL',
    category: SkillCategory.DATABASE,
    aliases: ['mysql8', 'mariadb'],
    relatedSkills: ['sql', 'database-design'],
    description: 'Open-source relational database management system'
  },
  {
    standardizedName: 'mongodb',
    displayName: 'MongoDB',
    category: SkillCategory.DATABASE,
    aliases: ['mongo'],
    relatedSkills: ['nosql', 'mongoose', 'aggregation'],
    description: 'Document-oriented NoSQL database'
  },
  {
    standardizedName: 'redis',
    displayName: 'Redis',
    category: SkillCategory.DATABASE,
    aliases: ['redis-cache'],
    relatedSkills: ['caching', 'session-management'],
    description: 'In-memory data structure store'
  },

  // Cloud Platforms
  {
    standardizedName: 'aws',
    displayName: 'Amazon Web Services',
    category: SkillCategory.CLOUD_PLATFORM,
    aliases: ['amazon-web-services', 'ec2', 's3', 'lambda'],
    relatedSkills: ['cloud-computing', 'devops', 'docker'],
    description: 'Cloud computing platform'
  },
  {
    standardizedName: 'azure',
    displayName: 'Microsoft Azure',
    category: SkillCategory.CLOUD_PLATFORM,
    aliases: ['microsoft-azure', 'azure-cloud'],
    relatedSkills: ['cloud-computing', 'devops'],
    description: 'Microsoft cloud computing platform'
  },
  {
    standardizedName: 'gcp',
    displayName: 'Google Cloud Platform',
    category: SkillCategory.CLOUD_PLATFORM,
    aliases: ['google-cloud', 'gcloud'],
    relatedSkills: ['cloud-computing', 'kubernetes'],
    description: 'Google cloud computing platform'
  },

  // DevOps Tools
  {
    standardizedName: 'docker',
    displayName: 'Docker',
    category: SkillCategory.DEVOPS_TOOL,
    aliases: ['containerization'],
    relatedSkills: ['kubernetes', 'devops', 'ci-cd'],
    description: 'Platform for developing, shipping, and running applications'
  },
  {
    standardizedName: 'kubernetes',
    displayName: 'Kubernetes',
    category: SkillCategory.DEVOPS_TOOL,
    aliases: ['k8s'],
    relatedSkills: ['docker', 'container-orchestration', 'devops'],
    description: 'Container orchestration platform'
  },
  {
    standardizedName: 'git',
    displayName: 'Git',
    category: SkillCategory.DEVOPS_TOOL,
    aliases: ['version-control', 'github', 'gitlab'],
    relatedSkills: ['github', 'gitlab', 'bitbucket'],
    description: 'Distributed version control system'
  },

  // Digital Marketing Skills
  {
    standardizedName: 'seo',
    displayName: 'Search Engine Optimization',
    category: SkillCategory.DIGITAL_MARKETING,
    aliases: ['search-engine-optimization', 'organic-search'],
    relatedSkills: ['google-analytics', 'content-marketing', 'keyword-research'],
    description: 'Practice of increasing website visibility in search engines'
  },
  {
    standardizedName: 'sem',
    displayName: 'Search Engine Marketing',
    category: SkillCategory.DIGITAL_MARKETING,
    aliases: ['search-engine-marketing', 'paid-search'],
    relatedSkills: ['google-ads', 'ppc', 'keyword-research'],
    description: 'Form of Internet marketing that involves paid advertising'
  },
  {
    standardizedName: 'social-media-marketing',
    displayName: 'Social Media Marketing',
    category: SkillCategory.DIGITAL_MARKETING,
    aliases: ['smm', 'social-marketing'],
    relatedSkills: ['content-creation', 'facebook-ads', 'instagram-marketing'],
    description: 'Use of social media platforms to promote products or services'
  },
  {
    standardizedName: 'google-ads',
    displayName: 'Google Ads',
    category: SkillCategory.MARKETING_TOOL,
    aliases: ['google-adwords', 'ppc', 'pay-per-click'],
    relatedSkills: ['sem', 'keyword-research', 'conversion-optimization'],
    description: 'Online advertising platform developed by Google'
  },

  // Soft Skills
  {
    standardizedName: 'leadership',
    displayName: 'Leadership',
    category: SkillCategory.SOFT_SKILL,
    aliases: ['team-leadership', 'management'],
    relatedSkills: ['communication', 'project-management', 'mentoring'],
    description: 'Ability to guide and influence others'
  },
  {
    standardizedName: 'communication',
    displayName: 'Communication',
    category: SkillCategory.SOFT_SKILL,
    aliases: ['verbal-communication', 'written-communication'],
    relatedSkills: ['presentation', 'public-speaking', 'collaboration'],
    description: 'Ability to convey information effectively'
  },
  {
    standardizedName: 'problem-solving',
    displayName: 'Problem Solving',
    category: SkillCategory.SOFT_SKILL,
    aliases: ['analytical-thinking', 'critical-thinking'],
    relatedSkills: ['decision-making', 'creativity', 'research'],
    description: 'Ability to find solutions to difficult issues'
  },
  {
    standardizedName: 'teamwork',
    displayName: 'Teamwork',
    category: SkillCategory.SOFT_SKILL,
    aliases: ['collaboration', 'team-player'],
    relatedSkills: ['communication', 'leadership', 'conflict-resolution'],
    description: 'Ability to work effectively with others'
  },
];

async function seedMasterSkills() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const masterSkillsRepository = app.get<Repository<MasterSkillsDictionary>>(
    getRepositoryToken(MasterSkillsDictionary)
  );

  console.log('Starting to seed master skills dictionary...');

  for (const skillData of MASTER_SKILLS) {
    // Check if skill already exists
    const existingSkill = await masterSkillsRepository.findOne({
      where: { standardizedName: skillData.standardizedName }
    });

    if (!existingSkill) {
      const skill = masterSkillsRepository.create({
        ...skillData,
        popularityScore: 10, // Default popularity
        demandScore: 10, // Default demand
        isActive: true,
        createdBy: 'seed-script',
      });

      await masterSkillsRepository.save(skill);
      console.log(`✓ Added skill: ${skillData.displayName}`);
    } else {
      console.log(`- Skill already exists: ${skillData.displayName}`);
    }
  }

  console.log('Master skills dictionary seeding completed!');
  await app.close();
}

// Run the seed function
seedMasterSkills().catch(error => {
  console.error('Error seeding master skills:', error);
  process.exit(1);
});