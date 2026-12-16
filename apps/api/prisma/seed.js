// Seeds the global framework catalogue. Idempotent (upserts).
// Titles are short paraphrases for mapping purposes; licensed framework text
// must be sourced from the standards bodies (see plan section 16, risk R2).
const { PrismaClient } = require('@prisma/client');

const FRAMEWORKS = [
  {
    code: 'COSO-2013',
    name: 'COSO Internal Control - Integrated Framework',
    version: '2013',
    requirements: [
      ['P1', 'Demonstrates commitment to integrity and ethical values'],
      ['P2', 'Board exercises oversight responsibility'],
      ['P3', 'Establishes structure, authority and responsibility'],
      ['P4', 'Demonstrates commitment to competence'],
      ['P5', 'Enforces accountability'],
      ['P6', 'Specifies suitable objectives'],
      ['P7', 'Identifies and analyzes risk'],
      ['P8', 'Assesses fraud risk'],
      ['P9', 'Identifies and analyzes significant change'],
      ['P10', 'Selects and develops control activities'],
      ['P11', 'Selects and develops general controls over technology'],
      ['P12', 'Deploys control activities through policies and procedures'],
      ['P13', 'Uses relevant, quality information'],
      ['P14', 'Communicates internally'],
      ['P15', 'Communicates externally'],
      ['P16', 'Conducts ongoing and/or separate evaluations'],
      ['P17', 'Evaluates and communicates deficiencies'],
    ],
  },
  {
    code: 'ISO27001-2022',
    name: 'ISO/IEC 27001 Annex A',
    version: '2022',
    requirements: [
      ['A.5.1', 'Policies for information security'],
      ['A.5.15', 'Access control'],
      ['A.5.18', 'Access rights'],
      ['A.5.24', 'Incident management planning and preparation'],
      ['A.5.30', 'ICT readiness for business continuity'],
      ['A.6.3', 'Information security awareness, education and training'],
      ['A.8.2', 'Privileged access rights'],
      ['A.8.5', 'Secure authentication'],
      ['A.8.13', 'Information backup'],
      ['A.8.15', 'Logging'],
      ['A.8.16', 'Monitoring activities'],
      ['A.8.24', 'Use of cryptography'],
      ['A.8.32', 'Change management'],
    ],
  },
  {
    code: 'SOC2-TSC',
    name: 'SOC 2 Trust Services Criteria',
    version: '2017 (rev. 2022)',
    requirements: [
      ['CC1.1', 'Commitment to integrity and ethical values'],
      ['CC3.2', 'Identifies and analyzes risk'],
      ['CC5.2', 'Selects and develops general controls over technology'],
      ['CC6.1', 'Logical access security software, infrastructure and architectures'],
      ['CC6.2', 'User registration and authorization'],
      ['CC6.3', 'Role-based access and removal'],
      ['CC7.2', 'Monitors system components for anomalies'],
      ['CC7.3', 'Evaluates security events'],
      ['CC8.1', 'Change management'],
      ['A1.2', 'Backup and recovery infrastructure'],
    ],
  },
  {
    code: 'NIST-CSF-2.0',
    name: 'NIST Cybersecurity Framework',
    version: '2.0',
    requirements: [
      ['GV.RM', 'Risk management strategy'],
      ['GV.SC', 'Cybersecurity supply chain risk management'],
      ['ID.AM', 'Asset management'],
      ['ID.RA', 'Risk assessment'],
      ['PR.AA', 'Identity management, authentication and access control'],
      ['PR.DS', 'Data security'],
      ['PR.PS', 'Platform security'],
      ['DE.CM', 'Continuous monitoring'],
      ['RS.MA', 'Incident management'],
      ['RC.RP', 'Incident recovery plan execution'],
    ],
  },
  {
    code: 'SOX-ITGC',
    name: 'SOX IT General Controls (common domains)',
    version: '2024',
    requirements: [
      ['ITGC-AC', 'Access to programs and data'],
      ['ITGC-CM', 'Program changes'],
      ['ITGC-PD', 'Program development'],
      ['ITGC-CO', 'Computer operations'],
    ],
  },
];

async function main() {
  const prisma = new PrismaClient();
  try {
    for (const fw of FRAMEWORKS) {
      const framework = await prisma.framework.upsert({
        where: { code: fw.code },
        update: { name: fw.name, version: fw.version },
        create: { code: fw.code, name: fw.name, version: fw.version },
      });
      for (const [code, title] of fw.requirements) {
        await prisma.requirement.upsert({
          where: { frameworkId_code: { frameworkId: framework.id, code } },
          update: { title },
          create: { frameworkId: framework.id, code, title },
        });
      }
      console.log(`Seeded ${fw.code} (${fw.requirements.length} requirements)`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
